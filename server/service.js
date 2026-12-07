import { evolutionPeriods, evolutionWindows, monthEvolution } from "../src/domain/month-evolution.js";
import { summarize } from "../src/domain/summary.js";
import { createHash } from "../src/portfolio/crypto.js";
import { DomainError, applyOperation, present, transferGroups, validPeriod } from "../src/domain/ledger.js";
import { PREPARE_MS, retryReady } from "./storage/write-safety.js";
import { compactOperations } from "./storage/operation-history.js";
import { importContext } from "./import/context.js";
import { ledgerCsv } from "./storage/ledger-csv.js";
function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((key) => [key, canonical(value[key])]),
    );
  return value;
}
function monthSnapshot(state, period) {
  if (!validPeriod(period)) throw new DomainError("Período inválido.");
  const entries = state.entries.filter((entry) => !entry.deleted && entry.period === period)
    .sort((a, b) => a.id.localeCompare(b.id));
  return createHash("sha256").update(JSON.stringify(canonical([period, entries]))).digest("hex");
}
function transferSnapshot(snapshot, groups) {
  return createHash("sha256").update(JSON.stringify(canonical([snapshot, groups]))).digest("hex");
}
export class LedgerService {
  constructor(storage, { writable = false, journal, coordinator, now = Date.now, authorizeWrite = async () => {} } = {}) {
    this.authorizeWrite = authorizeWrite;
    this.now = now;
    this.coordinator = coordinator;
    this.storage = storage;
    this.writable = writable;
    this.journal = journal || {
      value: null,
      async read() {
        return this.value;
      },
      async write(value) {
        this.value = value;
      },
    };
    this.queue = Promise.resolve();
  }
  async read(period) {
    const state = await this.storage.read();
    const month = present(state, period);
    const snapshot = monthSnapshot(state, period);
    return { ...month, snapshot, transferSnapshot: transferSnapshot(snapshot, month.repasses), storageWarnings: this.storage.warnings?.(state) || [] };
  }
  async readEvolution(end, count) {
    if (!validPeriod(end) || !evolutionWindows.includes(count))
      throw new DomainError("Período de evolução inválido.");
    const periods = evolutionPeriods(end, count);
    if (periods.some((period) => !validPeriod(period)))
      throw new DomainError("Intervalo de evolução inválido.");
    const state = await this.storage.read();
    const categoryNames = new Map(state.categories.map(({ id, name }) => [id, name]));
    const entries = state.entries.map((entry) => ({ ...entry, category: categoryNames.get(entry.categoryId) }));
    return { months: monthEvolution(entries, periods), storageWarnings: this.storage.warnings?.(state) || [] };
  }
  async csv(period) { return ledgerCsv(await this.storage.read(), period); }
  serialized(task) {
    const result = this.queue.then(task);
    this.queue = result.catch(() => {});
    return result;
  }
  async exclusive(operation, run) {
      if (!this.writable)
        throw new DomainError(
          "Gravação ainda não habilitada neste ambiente.",
          503,
        );
      await this.authorizeWrite();
      if (!/^[a-zA-Z0-9_-]{8,128}$/.test(operation.id || ""))
        throw new DomainError("Informe uma chave de operação válida.");
      const lease = this.coordinator ? await this.coordinator.acquire(operation, this.storage) : null;
      try {
        const value = await run(lease);
        try {
          if (lease) await this.coordinator.release(lease);
        } catch {
          /* Committed operation is durable; next acquisition reconciles release. */
        }
        return value;
      } catch (error) {
        if (!error.uncertainCommit) {
          try {
            if (lease) await this.coordinator.release(lease);
          } catch {
            /* Leave a blocking lease rather than risk overlapping writes. */
          }
        }
        throw error;
      }
  }
  execute(action, input, key) {
    const hash = createHash("sha256")
      .update(JSON.stringify(canonical({ action, input })))
      .digest("hex");
    const operation = { id: key, hash };
    return this.serialized(() => this.exclusive(operation, (lease) => this.transact(action, input, key, hash, lease)));
  }
  async reconcilePending(state, operation) {
    const pending = await this.journal.read();
    if (pending) {
      const committed = state.operations.find(
        (o) => o.id === pending.id && o.hash === pending.hash,
      );
      if (!committed && !retryReady(pending, operation, this.now()))
        throw new DomainError(
          "Há uma gravação sem confirmação. Escrita suspensa: preserve a chave e os campos. Consulte o recibo; um envio já despachado não é liberado pela passagem do tempo. Se o recibo continuar ausente, suspenda os escritores antes da conciliação operacional.",
          503,
        );
      await this.journal.write(null);
    }
  }
  async transact(action, input, key, hash, lease) {
    const state = await this.storage.read();
    await this.reconcilePending(state, { id: key, hash });
    const existing = state.operations.find((o) => o.id === key);
    if (existing) {
      if (existing.hash !== hash)
        throw new DomainError("A chave já foi usada para outra operação.", 409);
      if (existing.result?.kind === "receipt")
        throw new DomainError("Esta operação antiga já foi gravada. Recarregue os dados para consultar o resultado; não a envie com outra chave.", 409);
      return existing.result;
    }
    // Retries of an absent batch must produce the same record IDs, even after restart.
    // 128 bits keep IDs stable and collision-resistant while 200 selections still
    // fit the API's 16 KiB body, including suffixes from earlier month copies.
    if (action === "repasse.update" && input.snapshot !== importContext(state).snapshot)
      throw new DomainError("Os dados do mês mudaram. Consulte o repasse novamente antes de salvar os vínculos.", 409);
    if (["repasse.save", "repasse.delete"].includes(action) &&
      input.snapshot !== transferSnapshot(monthSnapshot(state, input.period), transferGroups(state, input.period)))
      throw new DomainError("Os grupos ou lançamentos mudaram. Reabra o painel antes de continuar.", 409);
    if (action === "month.delete" || (action === "month.copy" && input.mode !== undefined)) {
      const period = action === "month.delete" ? input.period : input.targetPeriod;
      if (input.snapshot !== monthSnapshot(state, period))
        throw new DomainError("Os lançamentos deste mês mudaram. Reabra o painel para conferir os dados atuais.", 409);
    }
    const entityId = createHash("sha256").update(`${key}:${hash}`).digest("hex").slice(0, 32);
    const result = applyOperation(state, action, input, entityId);
    try {
      for (const period of state.periods) summarize(state.entries, period.id);
    } catch {
      throw new DomainError("O total excede a precisão monetária suportada.");
    }
    state.operations.push({
      id: key,
      hash,
      result: structuredClone(result),
      createdAt: new Date().toISOString(),
    });
    compactOperations(state.operations);
    await this.guardedCommit({ id: key, hash }, lease, (guards) => this.storage.commit(state, guards));
    return result;
  }
  async guardedCommit(operation, lease, commit) {
    const attempt = { ...operation, phase: "prepared", startedAt: new Date(this.now()).toISOString() };
    await this.journal.write(attempt);
    const beforeWrite = async () => {
      if (this.now() - Date.parse(attempt.startedAt) >= PREPARE_MS)
        throw Object.assign(new DomainError("Tentativa expirou antes do envio. Repita a mesma operação.", 503), { definite: true });
      if (lease) await this.coordinator.assertCurrent(lease);
    };
    const onDispatch = async () => {
      if (lease) await this.coordinator.markDispatched(lease);
      attempt.phase = "dispatched";
      await this.journal.write(attempt);
    };
    try {
      await beforeWrite();
      await commit({ beforeWrite, onDispatch });
    } catch (error) {
      if (error.definite) await this.journal.write(null);
      const failure = new DomainError(
        error.definite && error instanceof DomainError ? error.message : "Não foi possível confirmar a gravação. Preserve os campos e a chave da operação.",
        error.definite && error instanceof DomainError ? error.status : 503,
      );
      failure.uncertainCommit = !error.definite;
      throw failure;
    }
    await this.journal.write(null);
  }
}

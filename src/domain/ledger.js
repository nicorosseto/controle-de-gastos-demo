import { copiedSourceIds, planMonthCopy } from "./month-copy.js";
import { readInstallment, validateInstallment, installmentAlreadyInMonth } from "./installments.js";
import { parseBrDate } from "./dates.js";
export class DomainError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}
export const normalizeName = (value) =>
  String(value || "")
    .normalize("NFKC")
    .trim()
    .replace(/\s+/g, " ")
    .toLocaleLowerCase("pt-BR");
export function validPeriod(value) {
  return (
    typeof value === "string" && /^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(value)
  );
}
export function validDate(value) {
  return (
    value === "" ||
    value === undefined ||
    value === null ||
    (typeof value === "string" &&
      /^\d{4}-\d{2}-\d{2}$/.test(value) &&
      parseBrDate(value.split("-").reverse().join("/")) === value)
  );
}
export function previousMonth(period) {
  const [year, month] = period.split("-").map(Number);
  return new Date(Date.UTC(year, month - 2, 1)).toISOString().slice(0, 7);
}
export function localToday(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const get = (type) => parts.find((p) => p.type === type).value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}
export const overdue = (entry, today = localToday()) =>
  !entry.deleted &&
  ["despesa", "extra"].includes(entry.type) &&
  entry.status === "Pendente" &&
  !!entry.due &&
  entry.due < today;
export const isTransferExpense = (entry) => ["despesa", "extra"].includes(entry.type);
export function validateEntry(input, state, previous) {
  const type = input.type;
  if (!["despesa", "extra", "salario", "reserva"].includes(type))
    throw new DomainError("Tipo inválido.");
  const income = ["salario", "reserva"].includes(type);
  if (
    !(income ? ["Previsto", "Recebido"] : ["Pendente", "Pago"]).includes(
      input.status,
    )
  )
    throw new DomainError("Situação incompatível com o tipo.");
  if(typeof input.description !== 'string') throw new DomainError('Descrição deve ser texto.');
  if(input.isInvoice !== undefined && typeof input.isInvoice !== 'boolean') throw new DomainError('Tipo de fatura inválido.');
  const description = input.description.trim();
  if (!description || description.length > 120)
    throw new DomainError("Informe descrição de até 120 caracteres.");
  if (!Number.isSafeInteger(input.cents) || input.cents <= 0)
    throw new DomainError("Valor deve ser positivo em centavos inteiros.");
  const due = input.due || "";
  if (!validDate(due) || !validDate(input.effective || ""))
    throw new DomainError("Data civil inválida.");
  const period = input.period || due.slice(0, 7);
  if (!validPeriod(period)) throw new DomainError("Informe o mês financeiro.");
  const category = state.categories.find(
    (c) => c.id === input.categoryId && !c.archived,
  );
  if (
    !category &&
    !(
      previous &&
      previous.categoryId === input.categoryId &&
      state.categories.some((c) => c.id === input.categoryId)
    )
  )
    throw new DomainError("Selecione uma categoria ativa.");
  if (typeof input.include !== "boolean")
    throw new DomainError("Informe se o lançamento integra o saldo.");
  if (input.reference && !validPeriod(input.reference))
    throw new DomainError("Referência inválida.");
  const needsConfirmation = previous
    ? period !== previous.period ||
      (due !== previous.due && due && due.slice(0, 7) !== previous.period)
    : due && due.slice(0, 7) !== period;
  if (needsConfirmation && input.confirmPeriodChange !== true)
    throw new DomainError(
      "Confirme o mês financeiro e a manutenção do vencimento antes de continuar.",
      409,
    );
  if(input.notes !== undefined && typeof input.notes !== 'string') throw new DomainError('Observação deve ser texto.');
  const notes = input.notes || '';
  if (notes.length > 2000)
    throw new DomainError("Observação deve ter até 2000 caracteres.");
  return {
    type,
    description,
    cents: input.cents,
    status: input.status,
    categoryId: input.categoryId,
    period,
    due,
    reference:
      input.reference || (input.isInvoice ? previousMonth(period) : ""),
    effective: input.effective || "",
    include: input.include,
    notes,
    isInvoice: input.isInvoice ?? previous?.isInvoice ?? false,
  };
}
function deleteEntries(state, entries) {
  for (const entry of entries) {
    entry.deleted = true;
    entry.version++;
  }
  unlinkTransfers(state, new Set(entries.map((entry) => entry.id)));
}
function unlinkTransfers(state, ids) {
  for (const group of state.repasses) {
    group.entryIds = group.entryIds.filter((value) => !ids.has(value));
  }
}

export function applyOperation(state, action, input, id) {
  if (action === "repasse.delete") {
    if (!validPeriod(input.period) || typeof input.groupId !== "string" || !input.groupId || input.confirm !== true)
      throw new DomainError("Confirme qual grupo deve ser excluído.");
    const index = state.repasses.findIndex((group) => group.period === input.period && group.id === input.groupId);
    if (index === -1)
      throw new DomainError("O grupo não pertence a este mês ou foi alterado. Reabra o painel.", 409);
    state.repasses.splice(index, 1);
    if (state.transferNames)
      state.transferNames = state.transferNames.filter((group) => group.id !== input.groupId);
    return { kind: "repasse-delete", id: input.groupId, period: input.period };
  }
  if (action === "repasse.update" || action === "repasse.save") {
    if (!validPeriod(input.period) || !Array.isArray(input.entryIds) || input.entryIds.length > 200
      || input.entryIds.some((value) => typeof value !== "string") || new Set(input.entryIds).size !== input.entryIds.length)
      throw new DomainError("Selecione até 200 despesas distintas para o repasse do mês.");
    const groups = state.repasses.filter((group) => group.period === input.period);
    const named = action === "repasse.save";
    if (!named && groups.length > 1)
      throw new DomainError("Há mais de um repasse neste mês. Edite os grupos no Painel.", 409);
    const name = named && typeof input.name === "string" ? input.name.trim() : "";
    if (named && (!name || name.length > 60))
      throw new DomainError("Informe um nome de grupo com até 60 caracteres.");
    const previous = named ? groups.find((group) => group.id === input.groupId) : groups[0];
    if (named && input.groupId !== undefined && !previous)
      throw new DomainError("O grupo não pertence a este mês ou foi alterado. Reabra o painel.", 409);
    if (named && !previous && !input.entryIds.length)
      throw new DomainError("Selecione ao menos uma despesa para criar o grupo.");
    let subtotal = 0;
    for (const entryId of input.entryIds) {
      const entry = state.entries.find((row) => row.id === entryId && !row.deleted && row.period === input.period && isTransferExpense(row));
      if (!entry) throw new DomainError("Uma despesa mudou ou não pertence a este mês. Atualize antes de salvar.", 409);
      subtotal += entry.cents || 0;
      if (!Number.isSafeInteger(subtotal)) throw new DomainError("O subtotal excede a precisão suportada.");
    }
    const group = previous || { id, period: input.period, entryIds: [] };
    group.entryIds = [...input.entryIds];
    if (!previous) state.repasses.push(group);
    if (named) {
      const names = state.transferNames ||= [];
      const current = names.find((row) => row.id === group.id);
      if (current) current.name = name;
      else names.push({ id: group.id, name });
    }
    return { kind: "repasse", ...group, ...(named && { name }), subtotal };
  }
  if (action === "month.delete") {
    const { period, mode, ids, confirm } = input;
    if (!validPeriod(period) || confirm !== true || !["all", "selected"].includes(mode))
      throw new DomainError("Confirme quais lançamentos devem ser excluídos.");
    const active = state.entries.filter((entry) => !entry.deleted && entry.period === period);
    if (mode === "selected" && (!Array.isArray(ids) || !ids.length || new Set(ids).size !== ids.length))
      throw new DomainError("Selecione lançamentos distintos para excluir.");
    const selected = mode === "selected" ? new Set(ids) : null;
    const entries = selected ? active.filter((entry) => selected.has(entry.id)) : active;
    if (selected && entries.length !== selected.size)
      throw new DomainError("A seleção mudou ou contém lançamentos de outro mês.", 409);
    if (!entries.length) throw new DomainError("Este mês não tem lançamentos para excluir.", 409);
    deleteEntries(state, entries);
    return { kind: "month-delete", period, count: entries.length };
  }
  if (action === "month.copy") {
    if (input.mode !== undefined && !["merge", "replace"].includes(input.mode))
      throw new DomainError("Escolha como copiar os lançamentos.");
    if (input.mode === "replace" && input.confirm !== true)
      throw new DomainError("Confirme a substituição dos lançamentos do mês.");
    const plan = planMonthCopy(state, input);
    // Validate the entire batch before changing the working state.
    const copies = plan.map(({ source, fields }, index) => ({
      sourceId: source.id,
      entry: { ...validateEntry(fields, state), id: `${id}-${index}`, version: 1, deleted: false },
      installment: fields.installment,
    }));
    if (input.mode === "replace")
      deleteEntries(state, state.entries.filter((entry) => !entry.deleted && entry.period === input.targetPeriod));
    state.entries.push(...copies.map((copy) => copy.entry));
    for (const { entry, installment } of copies) {
      if (installment) (state.installments ||= []).push({ id: entry.id, ...installment });
    }
    if (!state.periods.some((period) => period.id === input.targetPeriod))
      state.periods.push({ id: input.targetPeriod, reference: previousMonth(input.targetPeriod) });
    return { kind: "month-copy", sourcePeriod: input.sourcePeriod, targetPeriod: input.targetPeriod,
      copies: copies.map((copy) => ({ sourceId: copy.sourceId, id: copy.entry.id })) };
  }
  if (action === "category.create" || action === "category.update") {
    const old =
      action.endsWith("update") &&
      state.categories.find((c) => c.id === input.id);
    if (action.endsWith("update") && !old)
      throw new DomainError("Categoria não encontrada.", 404);
    if (old && input.version !== old.version)
      throw new DomainError(
        "A categoria mudou. Recarregue antes de editar.",
        409,
      );
    if(typeof input.name !== 'string' || (input.archived !== undefined && typeof input.archived !== 'boolean')) throw new DomainError('Dados da categoria inválidos.');
    const name = input.name.trim();
    if (!name || name.length > 60)
      throw new DomainError(
        "Nome de categoria deve ter entre 1 e 60 caracteres.",
      );
    const normalized = normalizeName(name);
    if (
      state.categories.some(
        (c) => c.id !== old?.id && normalizeName(c.name) === normalized,
      )
    )
      throw new DomainError("Já existe categoria com esse nome.", 409);
    const category = {
      id: old?.id || id,
      name,
      archived: input.archived ?? old?.archived ?? false,
      version: (old?.version || 0) + 1,
    };
    if (old) Object.assign(old, category);
    else state.categories.push(category);
    return category;
  }
  const old =
    action === "entry.create"
      ? null
      : state.entries.find((e) => e.id === input.id && !e.deleted);
  if (action !== "entry.create" && !old)
    throw new DomainError("Lançamento não encontrado.", 404);
  if (old && input.version !== old.version)
    throw new DomainError(
      "Este lançamento mudou em outra sessão. Recarregue antes de substituir.",
      409,
    );
  if (action === "entry.delete") {
    deleteEntries(state, [old]);
    return old;
  }
  if (!["entry.create", "entry.update"].includes(action))
    throw new DomainError("Operação desconhecida.");
  const fields = validateEntry(input, state, old);
  const entry = {
    ...fields,
    id: old?.id || id,
    version: (old?.version || 0) + 1,
    deleted: false,
  };
  const previousInstallment = readInstallment(state, entry.id);
  const installment = validateInstallment(input.installment, previousInstallment, entry);
  if (installment && installmentAlreadyInMonth(state, installment.seriesId, entry.period, entry.id))
    throw new DomainError("Já existe uma parcela deste parcelamento no mês escolhido.", 409);
  if (previousInstallment || installment) {
    state.installments = (state.installments || []).filter((row) => row.id !== entry.id);
    if (installment) state.installments.push({ id: entry.id, ...installment });
  }
  if (old && (old.period !== entry.period || !isTransferExpense(entry))) unlinkTransfers(state, new Set([old.id]));
  if (old) Object.assign(old, entry);
  else state.entries.push(entry);
  if (!state.periods.some((p) => p.id === entry.period))
    state.periods.push({ id: entry.period, reference: "" });
  return installment ? { ...entry, installment } : entry;
}
export function present(state, period) {
  if (!validPeriod(period)) throw new DomainError("Período inválido.");
  const categories = state.categories;
  const entries = state.entries
    .filter((e) => !e.deleted && e.period === period)
    .map((e) => {
      const installment = readInstallment(state, e.id);
      return {
        ...e,
        ...(installment && { installment }),
        category: categories.find((c) => c.id === e.categoryId)?.name || "Sem categoria",
        overdue: overdue(e),
      };
    });
  const repasses = transferGroups(state, period);
  return { entries, categories, periods: state.periods, copiedSourceIds: copiedSourceIds(state, period), repasses };
}

export function transferGroups(state, period) {
  return state.repasses.filter((group) => group.period === period).map((group) => {
    const name = state.transferNames?.find((row) => row.id === group.id)?.name;
    return name ? { ...group, name } : group;
  });
}

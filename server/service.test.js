import { describe, it, expect } from "vitest";
import { LedgerService } from "./service.js";
import { MemoryStorage, emptyState } from "./storage/memory.js";
import { summarize } from "../src/domain/summary.js";
import { fixtures } from "../src/preview/fixtures.js";
import { overdue, localToday, validateEntry } from "../src/domain/ledger.js";
const seed = () => ({
  ...emptyState(),
  categories: [{ id: "cat", name: "Casa", archived: false, version: 1 }],
});
const entry = (changes) => ({
  description: "Conta fictícia",
  type: "despesa",
  cents: 10000,
  status: "Pendente",
  categoryId: "cat",
  period: "2026-08",
  due: "2026-08-10",
  include: true,
  ...changes,
});
const setup = () => {
  const storage = new MemoryStorage(seed());
  return { storage, service: new LedgerService(storage, { writable: true }) };
};
describe("Domínio e operações persistentes", () => {
  it("cria e recarrega, repete criação sem duplicar e rejeita outra carga com mesma chave", async () => {
    const { storage, service } = setup();
    const created = await service.execute(
      "entry.create",
      entry(),
      "create-0001",
    );
    expect(
      await service.execute("entry.create", entry(), "create-0001"),
    ).toEqual(created);
    expect((await service.read("2026-08")).entries).toHaveLength(1);
    expect((await storage.read()).operations).toHaveLength(1);
    await expect(
      service.execute("entry.create", entry({ cents: 200 }), "create-0001"),
    ).rejects.toMatchObject({ status: 409 });
  });
  it("serializa alterações concorrentes, mantém realizado/projeção e impede versão antiga", async () => {
    const { service } = setup();
    const created = await service.execute(
      "entry.create",
      entry(),
      "create-0002",
    );
    const results = await Promise.allSettled(
      ["update-0001", "update-0002"].map((key) =>
        service.execute("entry.update", { ...created, status: "Pago" }, key),
      ),
    );
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(
      results.filter((r) => r.status === "rejected")[0].reason.status,
    ).toBe(409);
    const data = await service.read("2026-08");
    expect(summarize(data.entries, "2026-08")).toMatchObject({
      pending: 0,
      paid: 10000,
      without: -10000,
    });
  });
  it("exclusão lógica remove efeito e vínculos, preservando rastreabilidade", async () => {
    const { service, storage } = setup();
    const created = await service.execute(
      "entry.create",
      entry(),
      "create-0003",
    );
    storage.state.repasses = [
      { id: "group", period: "2026-08", entryIds: [created.id] },
    ];
    await service.execute(
      "entry.delete",
      { id: created.id, version: 1 },
      "delete-0001",
    );
    expect((await service.read("2026-08")).entries).toHaveLength(0);
    expect((await storage.read()).entries[0].deleted).toBe(true);
    expect((await storage.read()).repasses[0].entryIds).toEqual([]);
  });
  it("reprograma com confirmação, mantém vencimento original e não carrega saldo de outro mês", async () => {
    const { service } = setup();
    const created = await service.execute(
      "entry.create",
      entry({ isInvoice: true }),
      "create-0004",
    );
    expect(created.reference).toBe("2026-07");
    await expect(
      service.execute(
        "entry.update",
        { ...created, period: "2026-09" },
        "move-00001",
      ),
    ).rejects.toMatchObject({ status: 409 });
    await service.execute(
      "entry.update",
      { ...created, period: "2026-09", confirmPeriodChange: true },
      "move-00002",
    );
    expect((await service.read("2026-08")).entries).toHaveLength(0);
    const items = (await service.read("2026-09")).entries;
    expect(items[0].due).toBe("2026-08-10");
    expect(items[0].reference).toBe("2026-07");
  });
  it("aceita limpar a referência pelo formulário novo e preserva o indicador legado", async () => {
    const { service } = setup();
    const existing = await service.execute("entry.create", entry({ isInvoice: true }), "seed-old-invoice");
    expect(existing.reference).toBe("2026-07");
    const edited = await service.execute("entry.update",
      entry({ id: existing.id, version: existing.version, reference: "" }), "clear-old-reference");
    expect(edited).toMatchObject({ reference: "", isInvoice: true });
    const paid = await service.execute("entry.update",
      entry({ id: edited.id, version: edited.version, reference: "", status: "Pago" }), "pay-without-reference");
    expect(paid).toMatchObject({ reference: "", isInvoice: true, status: "Pago" });
  });
  it("renomeia/arquiva categoria sem perder registros e impede novos vínculos com arquivadas", async () => {
    const { service } = setup();
    const created = await service.execute(
      "entry.create",
      entry(),
      "create-0005",
    );
    await service.execute(
      "category.update",
      { id: "cat", version: 1, name: "Moradia", archived: true },
      "category-001",
    );
    expect((await service.read("2026-08")).entries[0].category).toBe("Moradia");
    await expect(
      service.execute("entry.create", entry(), "create-0006"),
    ).rejects.toMatchObject({ status: 400 });
    await service.execute(
      "entry.update",
      { ...created, cents: 11000 },
      "update-0003",
    );
    await expect(
      service.execute(
        "category.create",
        { name: "  moradia  " },
        "category-002",
      ),
    ).rejects.toMatchObject({ status: 409 });
  });
  it("reconcilia timeout de commit já aplicado sem duplicar; congela se não confirmado", async () => {
    const { service, storage } = setup();
    const commit = storage.commit.bind(storage);
    storage.commit = async (state) => {
      await commit(state);
      throw new Error("timeout");
    };
    await expect(
      service.execute("entry.create", entry(), "timeout-001"),
    ).rejects.toMatchObject({ status: 503 });
    const confirmed = await service.execute(
      "entry.create",
      entry(),
      "timeout-001",
    );
    expect(confirmed.id).toBeTruthy();
    expect(storage.state.entries).toHaveLength(1);
    storage.commit = async () => {
      throw new Error("timeout before delivery");
    };
    await expect(
      service.execute("entry.create", entry(), "timeout-002"),
    ).rejects.toMatchObject({ status: 503 });
    await expect(
      service.execute("entry.create", entry(), "timeout-003"),
    ).rejects.toThrow("Escrita suspensa");
  });
  it("recusa gravação sem habilitação explícita", async () => {
    await expect(
      new LedgerService(new MemoryStorage(seed())).execute(
        "entry.create",
        entry(),
        "readonly-001",
      ),
    ).rejects.toMatchObject({ status: 503 });
  });
  it("compactação preserva chaves antigas e impede reaplicar criação depois da janela de resultados completos", async () => {
    const { service, storage } = setup();
    await service.execute("entry.create", entry(), "old-create-operation");
    for (let i = 0; i < 101; i++) await service.execute("category.create", { name: `Categoria ${i}` }, `compact-operation-${i}`);
    await expect(service.execute("entry.create", entry(), "old-create-operation")).rejects.toThrow("já foi gravada");
    expect(storage.state.entries).toHaveLength(1);
    expect(storage.state.operations[0].result.kind).toBe("receipt");
  });
  it("rejeita soma monetária fora da precisão sem aplicar mutação parcial", async () => {
    const { service, storage } = setup();
    await service.execute(
      "entry.create",
      entry({ cents: Number.MAX_SAFE_INTEGER }),
      "large-0001",
    );
    await expect(
      service.execute("entry.create", entry({ cents: 1 }), "large-0002"),
    ).rejects.toMatchObject({ status: 400 });
    expect(storage.state.entries).toHaveLength(1);
  });
  it("valida data, centavos, tipo e situação no servidor", () => {
    for (const changes of [
      { cents: 0 },
      { cents: 1.2 },
      { due: "2026-02-30" },
      { period: "08/2026" },
      { type: "outro" },
      { status: "Recebido" },
      { description: " " },
      { include: "true" },
    ])
      expect(() => validateEntry(entry(changes), seed())).toThrow();
  });
  it("usa data civil de São Paulo e atraso não depende de competência nem de vencimento vazio", () => {
    expect(localToday(new Date("2026-11-11T01:00:00Z"))).toBe("2026-11-10");
    expect(overdue(entry({ due: "" }), "2026-11-10")).toBe(false);
    expect(overdue(entry({ due: "2026-11-09" }), "2026-11-10")).toBe(true);
  });
  it("confirmar receita prevista altera somente realizado; RF05 mantém os números especificados", () => {
    const before = summarize(fixtures, "2026-11");
    const after = summarize(
      fixtures.map((e) => (e.id === "3" ? { ...e, status: "Recebido" } : e)),
      "2026-11",
    );
    expect(before).toMatchObject({
      pending: 75000,
      realized: 190000,
      realizedReserve: 220000,
      without: 115000,
      withReserve: 155000,
    });
    expect(after.realizedReserve).toBe(before.realizedReserve + 10000);
    expect(after.withReserve).toBe(before.withReserve);
  });
});

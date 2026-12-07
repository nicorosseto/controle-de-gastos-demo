import { it, expect } from "vitest";
import { LedgerService } from "./service.js";
import { emptyState, MemoryStorage } from "./storage/memory.js";
const makeEntry = (id, changes = {}) => ({
  id, version: 1, deleted: false, period: "2026-01", reference: "2025-12",
  description: "Conta mensal", type: "despesa", cents: 10000, status: "Pago",
  categoryId: "cat", due: "2026-01-31", effective: "2026-01-20", include: true,
  notes: "Exemplo", isInvoice: false, ...changes,
});
const setup = (entries) => {
  const storage = new MemoryStorage({ ...emptyState(), entries,
    categories: [{ id: "cat", name: "Casa", version: 1, archived: false }],
    periods: [{ id: "2026-01", reference: "2025-12" }],
  });
  return { storage, service: new LedgerService(storage, { writable: true }) };
};
const input = (entries) => ({ sourcePeriod: "2026-01", targetPeriod: "2026-02",
  entries: entries.map((entry) => ({ id: entry.id, version: entry.version })),
});
it("copia todos os tipos no mês destino sem pagamentos, ajusta dia 31 e preserva origem", async () => {
  const entries = [makeEntry("a"), makeEntry("b", { type: "extra" }),
    makeEntry("c", { type: "salario", status: "Recebido", due: "" }),
    makeEntry("d", { type: "reserva", status: "Recebido" })];
  const { service, storage } = setup(entries);
  await service.execute("month.copy", input(entries), "copy-all-0001");
  const result = await service.read("2026-02");
  expect(result.entries.map((entry) => entry.status)).toEqual(["Pendente", "Pendente", "Previsto", "Previsto"]);
  expect(result.entries.every((entry) => entry.period === "2026-02" && entry.reference === "2026-01" && entry.effective === "")).toBe(true);
  expect(result.entries[0].due).toBe("2026-02-28");
  expect(result.entries[2].due).toBe("");
  expect(new Set(result.entries.map((entry) => entry.id)).size).toBe(4);
  expect((await storage.read()).entries.slice(0, 4)).toEqual(entries);
  expect(result.copiedSourceIds).toEqual(["a", "b", "c", "d"]);
});
it("repetir mesma operação ou usar nova chave não duplica item já copiado, mesmo após excluir cópia", async () => {
  const source = makeEntry("a");
  const { service } = setup([source]);
  const result = await service.execute("month.copy", input([source]), "copy-0002");
  expect(await service.execute("month.copy", input([source]), "copy-0002")).toEqual(result);
  await expect(service.execute("month.copy", input([source]), "copy-0003")).rejects.toMatchObject({ status: 409 });
  const copied = (await service.read("2026-02")).entries[0];
  await service.execute("entry.delete", { id: copied.id, version: 1 }, "delete-copy-0001");
  await expect(service.execute("month.copy", input([source]), "copy-0004")).rejects.toMatchObject({ status: 409 });
});
it("lote inválido não grava parcialmente; versão antiga, categoria arquivada e rescisão são recusadas", async () => {
  const entries = [makeEntry("a"), makeEntry("b")];
  const { service, storage } = setup(entries);
  const stale = input(entries); stale.entries[1].version = 0;
  await expect(service.execute("month.copy", stale, "copy-stale-0001")).rejects.toMatchObject({ status: 409 });
  expect((await storage.read()).entries).toHaveLength(2);
  expect((await storage.read()).operations).toHaveLength(0);
  storage.state.categories[0].archived = true;
  await expect(service.execute("month.copy", input(entries), "copy-archived-0001")).rejects.toThrow("categoria ativa");
  storage.state.categories[0].archived = false;
  storage.state.entries[1].description = "Rescisão recebida";
  await expect(service.execute("month.copy", input(entries), "copy-oneoff-0001")).rejects.toThrow("pontual");
  storage.state.entries[1].description = "Recisão fictícia";
  await expect(service.execute("month.copy", input(entries), "copy-oneoff-0002")).rejects.toThrow("pontual");
  expect((await storage.read()).entries).toHaveLength(2);
  expect((await storage.read()).operations).toHaveLength(0);
});
it("cópia exige mês anterior, permite seleção parcial e respeita ano bissexto", async () => {
  const source = makeEntry("a", { period: "2024-01", due: "2024-01-31" });
  const { service } = setup([source, makeEntry("b", { period: "2024-01" })]);
  await expect(service.execute("month.copy", input([source]), "copy-wrong-0001")).rejects.toMatchObject({ status: 409 });
  await expect(service.execute("month.copy", { ...input([source]), targetPeriod: "2026-03" }, "copy-skipped-0001")).rejects.toThrow("imediatamente anterior");
  await service.execute("month.copy", { ...input([source]), sourcePeriod: "2024-01", targetPeriod: "2024-02" }, "copy-leap-0001");
  expect((await service.read("2024-02")).entries[0].due).toBe("2024-02-29");
  expect((await service.read("2024-02")).entries).toHaveLength(1);
});
it("WRITE_ENABLED false impede lote sem gravar", async () => {
  const source = makeEntry("a"); const { storage } = setup([source]);
  const service = new LedgerService(storage, { writable: false });
  await expect(service.execute("month.copy", input([source]), "copy-disabled-0001")).rejects.toMatchObject({ status: 503 });
  expect((await storage.read()).entries).toHaveLength(1);
});

it("mescla sem repetir equivalente ou cópia antiga e preserva as versões do destino", async () => {
  const source = makeEntry("origem");
  const extra = makeEntry("outro", { description: "Nova despesa" });
  const destination = makeEntry("destino", { period: "2026-02", description: " CONTA  MENSAL " });
  const { service } = setup([source, extra, destination]);
  const merge = { mode: "merge", snapshot: (await service.read("2026-02")).snapshot };
  await expect(service.execute("month.copy", { ...input([source, extra]), ...merge }, "mesclar-0001")).rejects.toThrow("equivalente");
  expect((await service.read("2026-02")).entries.map(({ id }) => id)).toEqual(["destino"]);
  await service.execute("month.copy", { ...input([extra]), ...merge }, "mesclar-0002");
  const next = await service.read("2026-02");
  await expect(service.execute("month.copy", { ...input([extra]), ...merge, snapshot: next.snapshot }, "mesclar-0003")).rejects.toThrow("já foi copiado");
  expect(next.entries.find(({ id }) => id === "destino")).toMatchObject(destination);
  expect(next.entries).toHaveLength(2);
});

it("substitui em uma gravação, exige confirmação e rejeita versão antiga sem apagar nada", async () => {
  const source = makeEntry("origem");
  const prior = makeEntry("destino", { period: "2026-02" });
  const { storage, service } = setup([source, prior]);
  storage.state.installments = [{ id: source.id, seriesId: "serie", total: 12, number: 4 },
    { id: prior.id, seriesId: "serie", total: 12, number: 5 }];
  storage.state.repasses = [{ id: "grupo", period: prior.period, entryIds: [prior.id] }];
  const snapshot = (await service.read(prior.period)).snapshot;
  const replace = { ...input([source]), mode: "replace", snapshot };
  await expect(service.execute("month.copy", replace, "replace-no-confirm")).rejects.toThrow("Confirme");
  await expect(service.execute("month.copy", { ...replace, confirm: true, snapshot: "antigo" }, "replace-stale")).rejects.toMatchObject({ status: 409 });
  await expect(service.execute("month.copy", { ...replace, confirm: true, entries: [{ id: source.id, version: 0 }] }, "replace-old-source")).rejects.toMatchObject({ status: 409 });
  expect((await service.read(prior.period)).entries.map(({ id }) => id)).toEqual([prior.id]);
  const confirmed = { ...replace, confirm: true };
  const receipt = await service.execute("month.copy", confirmed, "replace-confirmed");
  expect(await service.execute("month.copy", confirmed, "replace-confirmed")).toEqual(receipt);
  const destination = await service.read(prior.period);
  expect(destination.entries).toHaveLength(1);
  expect(destination.entries[0]).toMatchObject({ installment: { seriesId: "serie", total: 12, number: 5 } });
  expect(destination.repasses[0].entryIds).toEqual([]);
  expect((await service.read(source.period)).entries[0]).toMatchObject({ id: source.id, installment: { number: 4 } });
});

it("exclui só os selecionados, limpa o mês sob confirmação e permite copiar novamente", async () => {
  const source = makeEntry("origem");
  const income = makeEntry("renda", { period: "2026-02", type: "salario", status: "Recebido" });
  const extra = makeEntry("extra", { period: "2026-02", type: "extra" });
  const { service } = setup([source, income, extra]);
  const period = "2026-02";
  const snapshot = (await service.read(period)).snapshot;
  const priorCopy = await service.execute("month.copy", { ...input([source]), mode: "merge", snapshot }, "mesclar-inicio");
  const current = await service.read(period);
  const remove = { period, mode: "selected", confirm: true, snapshot: current.snapshot };
  await expect(service.execute("month.delete", { ...remove, ids: [income.id, source.id] }, "delete-cross-month")).rejects.toMatchObject({ status: 409 });
  const receipt = await service.execute("month.delete", { ...remove, ids: [income.id, extra.id] }, "delete-selected");
  expect(receipt.count).toBe(2);
  const remaining = await service.read(period);
  expect(remaining.entries.map(({ id }) => id)).toEqual([priorCopy.copies[0].id]);
  await expect(service.execute("month.delete", { period, mode: "all", confirm: true, snapshot: current.snapshot }, "delete-stale")).rejects.toMatchObject({ status: 409 });
  await service.execute("month.delete", { period, mode: "all", confirm: true, snapshot: remaining.snapshot }, "delete-all");
  const empty = await service.read(period);
  expect(empty.entries).toEqual([]);
  expect(empty.copiedSourceIds).toEqual([]);
  await service.execute("month.copy", { ...input([source]), mode: "merge", snapshot: empty.snapshot }, "mesclar-novamente");
  expect((await service.read(period)).entries).toHaveLength(1);
  expect((await service.read(source.period)).entries).toHaveLength(1);
});

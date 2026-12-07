import assert from "node:assert/strict";
import { test } from "node:test";

globalThis.sessionStorage = new Map();
globalThis.localStorage = new Map();
for (const storage of [sessionStorage, localStorage]) {
  storage.getItem = (key) => storage.get(key) ?? null;
  storage.setItem = (key, value) => storage.set(key, value);
  storage.removeItem = (key) => storage.delete(key);
}
globalThis.fetch = () => assert.fail("A API de portfólio não deve acessar rede");
const { localApi, signIn } = await import("../src/portfolio/api.js");
const month = "/api/month/2026-12";
let csrf;
const write = (endpoint, body, method = "POST", key = crypto.randomUUID()) => localApi(endpoint, { method, body, key, csrf });

test("sessão fictícia, cadastro, pagamento, grupo, cópia, exclusão, evolução e CSV", async () => {
  await assert.rejects(localApi(month), { status: 401 });
  signIn(false);
  ({ csrf } = await localApi("/api/session"));
  const initial = await localApi(month);
  const internet = initial.entries.find(({ description }) => description === "Internet residencial");
  assert.equal(internet.status, "Pendente");
  await write("/api/entries/" + internet.id, { ...internet, status: "Pago" }, "PUT");
  const paid = await localApi(month);
  assert.equal(paid.summary.pending, initial.summary.pending - 12000);
  assert.equal(paid.summary.realizedReserve, initial.summary.realizedReserve - 12000);
  assert.equal(paid.summary.withReserve, initial.summary.withReserve);
  const payload = { ...internet, description: "Exemplo de cadastro", installment: { number: 2, total: 4 } };
  const idempotency = crypto.randomUUID();
  const created = await write("/api/entries", payload, "POST", idempotency);
  assert.equal((await write("/api/entries", payload, "POST", idempotency)).id, created.id);
  const group = await write("/api/repasses/2026-12", { name: "Grupo de revisão", entryIds: [created.id], snapshot: (await localApi(month)).transferSnapshot });
  assert.equal((await localApi(month)).repasses.find(({ id }) => id === group.id).name, "Grupo de revisão");
  await write("/api/repasses/2026-12", { groupId: group.id, confirm: true, snapshot: (await localApi(month)).transferSnapshot }, "DELETE");
  assert((await localApi(month)).entries.some(({ id }) => id === created.id));
  await write("/api/month-copy", { sourcePeriod: "2026-12", targetPeriod: "2027-01", entries: [{ id: created.id, version: created.version }] });
  const destination = await localApi("/api/month/2027-01");
  assert.equal(destination.entries[0].installment.number, 3);
  assert.equal(destination.entries[0].status, "Pendente");
  assert.equal((await localApi("/api/evolucao/2026-12/13")).months.length, 13);
  assert.match(await localApi("/api/export.csv?period=2026-12"), /Exemplo de cadastro/);
  await write("/api/entries/month/2026-12/delete", { mode: "selected", ids: [created.id], confirm: true, snapshot: (await localApi(month)).snapshot });
  assert(!(await localApi(month)).entries.some(({ id }) => id === created.id));
  assert(sessionStorage.getItem("cg-portfolio-dados-v1"));
  await write("/api/logout", {});
  await assert.rejects(localApi(month), { status: 401 });
});

import { LedgerService } from "../../server/service.js";
import { SheetsStorage } from "../../server/storage/sheets.js";
import { emptyState } from "../../server/storage/memory.js";
import { LimitedSheetsClient } from "./sheets-client.js";
import { fixtures, shiftMonth } from "../preview/fixtures.js";
import { summarize } from "../domain/summary.js";
import { DomainError } from "../domain/ledger.js";
import { defaultMonth } from "./routes.js";

const storageKey = "cg-portfolio-dados-v1";
const sessionKey = "cg-portfolio-sessao-v1";
const rememberedKey = "cg-portfolio-lembrar-v1";
const subject = "pessoa-ficticia";
const csrfToken = "csrf-demonstracao-local";

function seed() {
  const categories = [...new Set(fixtures.map((entry) => entry.category))].map((name, index) => ({
    id: `cat-${index}`, name, version: 1, archived: false,
  }));
  const periods = Array.from({ length: 13 }, (_, index) => {
    const id = shiftMonth(defaultMonth, index - 12);
    return { id, reference: shiftMonth(id, -1) };
  });
  const source = [...fixtures, { id: "internet", description: "Internet residencial", type: "despesa",
    cents: 12000, status: "Pendente", category: "Dia a dia", due: "2026-11-15", include: true }];
  const entries = periods.flatMap(({ id: period, reference }, ix) => source.map((entry, index) => ({
    ...entry,
    id: `demo-${period}-${entry.id}`, period, version: 1, deleted: false, reference,
    due: entry.due ? period + entry.due.slice(7) : "",
    cents: entry.cents + (index === 0 || entry.id === "internet" ? 0 : 100 * ix),
    notes: "", effective: "", isInvoice: false,
    categoryId: categories.find(({ name }) => name === entry.category).id,
  })));
  return {
    ...emptyState(), categories, periods, entries,
    repasses: [{ id: "grupo-casa-ficticio", period: defaultMonth, entryIds: [`demo-${defaultMonth}-5`, `demo-${defaultMonth}-6`] }],
    transferNames: [{ id: "grupo-casa-ficticio", name: "Casa" }],
  };
}

class LocalSheets extends LimitedSheetsClient {
  constructor() {
    super(seed());
    try {
      const saved = JSON.parse(sessionStorage.getItem(storageKey));
      if (Array.isArray(saved?.rows) && Array.isArray(saved?.sheets)) {
        this.rows = saved.rows;
        this.sheets = saved.sheets;
      }
    } catch { /* The example still runs when browser storage is unavailable. */ }
  }
  async request(params) {
    const result = await super.request(params);
    if (params.method === "POST") {
      try { sessionStorage.setItem(storageKey, JSON.stringify({ rows: this.rows, sheets: this.sheets })); }
      catch { /* The current view keeps running in memory. */ }
    }
    return result;
  }
}

const client = new LocalSheets();
const storage = new SheetsStorage("planilha-totalmente-ficticia", { client, fetchImplementation: client.fetch.bind(client) });
const service = new LedgerService(storage, { writable: true });
let active = sessionStorage.getItem(sessionKey) === "true" || Number(localStorage.getItem(rememberedKey)) > Date.now();

export function signIn(remember) {
  active = true;
  sessionStorage.setItem(sessionKey, "true");
  if (remember) localStorage.setItem(rememberedKey, String(Date.now() + 7 * 86400000));
}

const resetNotice = "cg-portfolio-reinicio";

export function consumeResetNotice() {
  const pending = sessionStorage.getItem(resetNotice) === "true";
  sessionStorage.removeItem(resetNotice);
  return pending;
}

export function resetPortfolio() {
  sessionStorage.removeItem(storageKey);
  sessionStorage.removeItem(sessionKey);
  sessionStorage.removeItem("cg_return");
  localStorage.removeItem(rememberedKey);
  for (const key of Object.keys(localStorage))
    if (/^(controle-gastos:|cg[-:])/.test(key) && key.includes(subject)) localStorage.removeItem(key);
  signIn(false);
  sessionStorage.setItem(resetNotice, "true");
  history.replaceState(null, "", `#/mes/${defaultMonth}`);
  location.reload();
}

const mutations = [
  ["POST", /^\/api\/month-copy$/, "month.copy"],
  ["POST", /^\/api\/entries\/month\/(?<period>[^/]+)\/delete$/, "month.delete"],
  ["POST", /^\/api\/entries$/, "entry.create"],
  ["PUT", /^\/api\/entries\/(?<id>[^/]+)$/, "entry.update"],
  ["DELETE", /^\/api\/entries\/(?<id>[^/]+)$/, "entry.delete"],
  ["POST", /^\/api\/categories$/, "category.create"],
  ["PUT", /^\/api\/categories\/(?<id>[^/]+)$/, "category.update"],
  ["PUT", /^\/api\/repasses\/(?<period>[^/]+)$/, "repasse.update"],
  ["POST", /^\/api\/repasses\/(?<period>[^/]+)$/, "repasse.save"],
  ["DELETE", /^\/api\/repasses\/(?<period>[^/]+)$/, "repasse.delete"],
];

export async function localApi(endpoint, { method = "GET", body, key, csrf, signal } = {}) {
  signal?.throwIfAborted();
  if (globalThis.navigator?.onLine === false) {
    const error = new DomainError("Sem conexão. Preserve os dados e tente novamente.", 503);
    error.network = true;
    throw error;
  }
  const { pathname, searchParams } = new URL(endpoint, "https://portfolio.invalid");
  if (pathname === "/api/config") return { loginConfigured: true, canRememberDevice: true };
  if (!active) throw new DomainError("Sessão de demonstração encerrada.", 401);
  if (method !== "GET" && csrf !== csrfToken) throw new DomainError("Confirme a sessão de demonstração.", 403);
  if (pathname === "/api/session") return { csrf: csrfToken, subject, writeEnabled: true, canInitialize: false };
  if (pathname === "/api/logout") {
    active = false;
    sessionStorage.removeItem(sessionKey);
    localStorage.removeItem(rememberedKey);
    return null;
  }
  let match = pathname.match(/^\/api\/month\/([^/]+)$/);
  if (match) {
    const data = await service.read(match[1]);
    return { ...data, summary: summarize(data.entries, match[1]) };
  }
  match = pathname.match(/^\/api\/evolucao\/([^/]+)\/(\d+)$/);
  if (match) return service.readEvolution(match[1], Number(match[2]));
  if (pathname === "/api/export.csv") return service.csv(searchParams.get("period") || undefined);
  for (const [verb, pattern, action] of mutations) {
    if (verb !== method) continue;
    const result = pathname.match(pattern);
    if (result) return service.execute(action, { ...body, ...result.groups }, key);
  }
  throw new DomainError("Recurso indisponível na demonstração.", 404);
}

import { emptyState } from "./memory.js";
import { MAX_BATCH_BYTES } from "./sheets-limits.js";
import { prepareTableUpdates, checkHeader } from "./table-batch.js";
import { optionalTables, tables } from "./schema.js";
import { DomainError } from "../../src/domain/ledger.js";
const readPause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
export { tables } from "./schema.js";
const numberFields = new Set(["cents", "version", "created", "preserved", "row", "part", "parts", "number", "total"]);
const booleanFields = new Set(["include", "archived", "deleted", "isInvoice"]);
const jsonFields = new Set(["entryIds", "result", "cells"]);
function decode(field, value) {
  if (jsonFields.has(field))
    return JSON.parse(value || (["entryIds", "cells"].includes(field) ? "[]" : "{}"));
  if (numberFields.has(field))
    return value === "" || value === undefined ? null : Number(value);
  if (booleanFields.has(field))
    return value === true || value === "TRUE" || value === "true";
  return value ?? "";
}
export class SheetsStorage {
  constructor(spreadsheetId, { client, auth, fetchImplementation = globalThis.fetch, readWait = readPause } = {}) {
    if (!/^[\w-]{20,}$/.test(spreadsheetId || ""))
      throw new Error("Configure uma planilha Google Sheets válida.");
    this.id = spreadsheetId;
    this.client = client;
    this.fetchImplementation = fetchImplementation;
    this.readWait = readWait;
    if (!client || !fetchImplementation) throw new Error("A réplica requer o armazenamento fictício.");
    this.auth = auth;
  }
  async request(path, { beforeWrite, onDispatch, ...options } = {}) {
    const url = `https://sheets.googleapis.com/v4/spreadsheets/${this.id}${path}`;
    if (options.method === "POST") {
      let request;
      try {
        const client = this.client || (await this.auth.getClient());
        const headers = new Headers(await client.getRequestHeaders(url));
        headers.set("content-type", "application/json");
        request = { method: "POST", headers, body: JSON.stringify(options.data), redirect: "error" };
        // Token refresh and body preparation must finish BEFORE the final lease
        // check. AuthClient.request can refresh/replay a POST after that check,
        // even with Gaxios retry:false, so mutation uses a single native fetch.
        await beforeWrite?.();
        await onDispatch?.();
      } catch (error) {
        error.definite = true; // No Sheets request has been dispatched.
        throw error;
      }
      const response = await this.fetchImplementation(url, { ...request, signal: AbortSignal.timeout(20000) });
      if (!response.ok)
        throw Object.assign(new Error("O Google Sheets recusou a solicitação de gravação."), { response: { status: response.status } });
      return { data: await response.json() };
    }
    const client = this.client || (await this.auth.getClient());
    const request = {
      url,
      timeout: 20000,
      retry: false,
      ...options,
    };
    try { return await client.request(request); }
    catch (error) {
      if (error.response?.status !== 429 || (options.method && !["GET", "HEAD"].includes(options.method))) throw error;
      const headers = error.response.headers, value = headers?.get?.("retry-after") ?? headers?.["retry-after"];
      await this.readWait(Math.min(60000, Math.max(1000, Number(value) * 1000 || 60000)));
      return client.request(request); // One bounded retry for a read; POST never uses this path.
    }
  }
  async metadata() {
    const { data } = await this.request(
      "?fields=sheets(properties(sheetId,title,gridProperties))",
    );
    const meta = new Map(
      data.sheets.map((sheet) => [sheet.properties.title, sheet.properties]),
    );
    for (const table of Object.values(tables))
      if (!meta.has(table.title))
        throw new Error("Estrutura da planilha não inicializada.");
    return meta;
  }
  async initialize() {
    const { data } = await this.request(
      "?fields=sheets(properties(sheetId,title))",
    );
    const present = new Set(data.sheets.map((sheet) => sheet.properties.title));
    const requests = Object.values(tables)
      .filter((table) => !present.has(table.title))
      .flatMap((table, index) => {
        const sheetId =
          Math.max(0, ...data.sheets.map((s) => s.properties.sheetId)) +
          index +
          1;
        return [
          { addSheet: { properties: { title: table.title, sheetId } } },
          {
            updateCells: {
              start: { sheetId, rowIndex: 0, columnIndex: 0 },
              rows: [
                {
                  values: table.fields.map((field) => ({
                    userEnteredValue: { stringValue: field },
                  })),
                },
              ],
              fields: "userEnteredValue",
            },
          },
        ];
      });
    if (requests.length)
      await this.request(":batchUpdate", {
        method: "POST",
        data: { requests },
      });
  }
  async read() {
    return (await this.readLayout()).state;
  }
  async readLayout() {
    const metadata = await this.metadata();
    const presentOptional = Object.entries(optionalTables).filter(([, table]) => metadata.has(table.title));
    const schema = { ...tables, ...Object.fromEntries(presentOptional) };
    const data = await this.readRows(schema);
    const state = emptyState();
    const raw = new Map();
    Object.entries(schema).forEach(([key, table], index) => {
      const rows = data.valueRanges[index].values || [];
      this.checkHeader(rows, table);
      raw.set(table.title, rows);
      state[key] = rows.slice(1).filter((row) => row[0]).map((row) =>
        Object.fromEntries(table.fields.map((field, column) => [field, decode(field, row[column])])),
      );
    });
    return { state, schema, layout: { metadata, rows: raw } };
  }
  checkHeader(rows, table) { return checkHeader(rows, table); }
  async readRows(schema = tables) {
    const query = Object.entries(schema)
      .map(([key, table]) => {
        const lastColumn = key in optionalTables ? String.fromCharCode(64 + table.fields.length) : "Z";
        return `ranges=${encodeURIComponent(`'${table.title}'!A:${lastColumn}`)}`;
      })
      .join("&");
    const { data } = await this.request(
      `/values:batchGet?${query}&valueRenderOption=UNFORMATTED_VALUE`,
    );
    return data;
  }
  warnings(state) {
    return new TextEncoder().encode(JSON.stringify(state)).byteLength >= MAX_BATCH_BYTES * 0.7
      ? ["Histórico volumoso. As gravações são incrementais; revise a capacidade antes de uma carga grande."] : [];
  }
  async prepare(state) {
    const { schema: existing, layout } = await this.readLayout();
    const schema = { ...existing };
    const migration = [];
    for (const [key, table] of Object.entries(optionalTables)) {
      if (existing[key] || !state[key]?.length) continue;
      schema[key] = table;
      const { title, fields } = table;
      const sheetId = Math.max(-1, ...[...layout.metadata.values()].map((sheet) => sheet.sheetId)) + 1;
      const properties = { title, sheetId, gridProperties: { rowCount: 1, columnCount: fields.length } };
      layout.metadata.set(title, properties);
      layout.rows.set(title, [fields]);
      migration.push(
        { addSheet: { properties } },
        { updateCells: {
          start: { sheetId, rowIndex: 0, columnIndex: 0 },
          rows: [{ values: fields.map((field) => ({ userEnteredValue: { stringValue: field } })) }],
          fields: "userEnteredValue",
        } },
      );
    }
    if (Object.keys(schema).some((key) => !Array.isArray(state[key])))
      throw new DomainError("A leitura não inclui todas as tabelas. Recarregue antes de gravar.", 409);
    const updates = prepareTableUpdates(state, layout.metadata, { valueRanges: Object.values(schema).map((table) => ({ values: layout.rows.get(table.title) })) }, schema);
    const requests = [...migration, ...updates];
    if (migration.length && new TextEncoder().encode(JSON.stringify({ requests })).byteLength > MAX_BATCH_BYTES)
      throw new DomainError("Lote acima do orçamento seguro de 1,8 MB. Reduza a quantidade por operação.", 413);
    return requests;
  }
  async commit(state, { beforeWrite, onDispatch } = {}) {
    let requests;
    try { requests = await this.prepare(state); }
    catch (error) { error.definite = true; throw error; }
    if (!requests.length) return;
    try {
      await this.request(":batchUpdate", {
        method: "POST",
        data: { requests },
        beforeWrite,
        onDispatch,
      });
    } catch (error) {
      if (
        error.response?.status >= 400 &&
        error.response.status < 500 &&
        error.response.status !== 408
      )
        error.definite = true;
      throw error;
    }
  }
}

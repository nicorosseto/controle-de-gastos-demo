import { tables } from "../../server/storage/sheets.js";
import { emptyState } from "../../server/storage/memory.js";
function googleValues(rows) {
  const result = structuredClone(rows).map((row) => {
    while (["", null, undefined].includes(row.at(-1)) && row.length) row.pop();
    return row;
  });
  while (result.at(-1)?.length === 0) result.pop();
  return result;
}
// Contract double, not a proof of the live Google service. Limits are deliberately
// independent of production constants, so raising a production limit fails tests.
export class LimitedSheetsClient {
  constructor(state = emptyState(), { now = Date.now, schema = tables } = {}) {
    this.now = now;
    this.sheets = Object.values(schema).map((table, sheetId) => ({ properties: {
      sheetId, title: table.title, gridProperties: { rowCount: 1000, columnCount: 26 },
    } }));
    this.rows = Object.entries(schema).map(([key, table]) => [table.fields, ...(state[key] || []).map((item) => table.fields.map((field) => {
      const value = item[field];
      return value == null ? "" : typeof value === "object" ? JSON.stringify(value) : value;
    }))]);
    this.sheets.forEach((sheet, index) => { sheet.properties.gridProperties.rowCount = Math.max(1000, this.rows[index].length); });
    this.batches = [];
    this.sentBatches = 0;
    this.pendingBatch = null;
    this.failOnce = "";
  }
  async getRequestHeaders() { return new Headers({ authorization: "Bearer fictional-test-token" }); }
  async fetch(url, options = {}) {
    try {
      const { data } = await this.request({ url: String(url), method: options.method || "GET", data: options.body ? JSON.parse(options.body) : undefined });
      return Response.json(data);
    } catch (error) {
      if (error.response?.status) return Response.json({ error: { message: error.message } }, { status: error.response.status });
      throw error;
    }
  }
  async request(req) {
    if (this.pendingBatch && this.now() >= this.pendingBatch.completeAt) {
      const pending = this.pendingBatch;
      this.pendingBatch = null;
      this.rows = pending.rows; this.sheets = pending.sheets;
      this.batches.push(pending.data);
    }
    if (req.url.includes("values:batchGet")) {
      const query = new URL(req.url, "https://example.invalid").searchParams.getAll("ranges");
      const selected = query.length ? query.map((range) => {
        const title = range.slice(1, range.lastIndexOf("'!")).replaceAll("''", "'");
        return this.rows[this.sheets.findIndex((sheet) => sheet.properties.title === title)] || [];
      }) : this.rows;
      return { data: { valueRanges: selected.map((values) => ({ values: googleValues(values) })) } };
    }
    if (req.url.includes("/values/")) {
      const range = decodeURIComponent(req.url.split("/values/")[1]), title = range.slice(1, range.lastIndexOf("'!")).replaceAll("''", "'");
      return { data: { values: googleValues(this.rows[this.sheets.findIndex((sheet) => sheet.properties.title === title)] || []) } };
    }
    if (req.method !== "POST") return { data: { properties: { title: this.title || "Fictional spreadsheet" }, sheets: structuredClone(this.sheets) } };
    const reject = (message) => { throw Object.assign(new Error(message), { response: { status: 400 } }); };
    // Google's 2 MB is a recommendation, treated conservatively by this contract.
    if (new TextEncoder().encode(JSON.stringify(req.data)).byteLength > 2000000) reject("contract: 2 MB payload budget");
    const rows = structuredClone(this.rows), sheets = structuredClone(this.sheets);
    for (const request of req.data.requests) {
      if (request.addSheet) {
        const properties = structuredClone(request.addSheet.properties);
        properties.gridProperties ||= { rowCount: 1000, columnCount: 26 };
        if (sheets.some((sheet) => sheet.properties.sheetId === properties.sheetId || sheet.properties.title === properties.title)
          || properties.sheetId !== sheets.length || properties.gridProperties.rowCount < 1 || properties.gridProperties.columnCount < 1)
          reject("contract: invalid new sheet");
        sheets.push({ properties }); rows.push([]);
      } else if (request.appendDimension) {
        const { sheetId, length } = request.appendDimension;
        sheets[sheetId].properties.gridProperties.rowCount += length;
      } else if (request.updateCells) {
        const { start, rows: updates } = request.updateCells;
        const grid = sheets[start.sheetId].properties.gridProperties;
        if (start.rowIndex + updates.length > grid.rowCount) reject("contract: outside grid");
        updates.forEach((update, offset) => {
          const row = rows[start.sheetId][start.rowIndex + offset] ||= [];
          update.values.forEach(({ userEnteredValue: value }, column) => {
            if (start.columnIndex + column >= grid.columnCount) reject("contract: outside columns");
            if (typeof value.stringValue === "string" && value.stringValue.length > 50000) reject("contract: 50,000 characters/cell");
            if (value.formulaValue !== undefined) reject("contract: unexpected formula");
            row[start.columnIndex + column] = value.stringValue ?? value.numberValue ?? value.boolValue ?? "";
          });
        });
      } else reject("contract: unsupported mutation");
    }
    if (sheets.reduce((count, sheet) => count + sheet.properties.gridProperties.rowCount * sheet.properties.gridProperties.columnCount, 0) > 10000000)
      reject("contract: 10 million cells");
    const fail = this.failOnce; this.failOnce = "";
    this.sentBatches++;
    if (fail === "pending") {
      // Independent, literal Sheets processing horizon. A new attempt must not
      // assume absence means failure while this atomic batch is still running.
      this.pendingBatch = { rows, sheets, data: structuredClone(req.data), completeAt: this.now() + 180000 };
      throw new Error("Response lost while Sheets is still processing the batch");
    }
    if (fail === "before") throw Object.assign(new Error("Sheets 180s processing timeout, batch absent"), { response: { status: 408 } });
    this.rows = rows; this.sheets = sheets;
    this.batches.push(structuredClone(req.data));
    if (fail === "after") throw new Error("Response lost after atomic batch");
    return { data: {} };
  }
}

import { DomainError } from "../../src/domain/ledger.js";
import { MAX_CELL_CHARACTERS, MAX_GRID_CELLS, MAX_BATCH_BYTES } from "./sheets-limits.js";

function encode(value) {
  if (value === null || value === undefined) return { stringValue: "" };
  if (typeof value === "boolean") return { boolValue: value };
  if (typeof value === "number") return { numberValue: value };
  const text = typeof value === "object" ? JSON.stringify(value) : String(value);
  if (text.length > MAX_CELL_CHARACTERS)
    throw new DomainError("Uma célula excede 50.000 caracteres do Google Sheets. Reduza o conteúdo antes de gravar.", 413);
  return { stringValue: text };
}
export function checkHeader(rows, table) {
  if (JSON.stringify(rows[0]) !== JSON.stringify(table.fields))
    throw new Error("Cabeçalho da planilha incompatível. Escrita bloqueada.");
}

// Pure batch preparation, shared by the live E1 adapter and dormant E2 preflight.
export function prepareTableUpdates(state, meta, current, schema) {
  const requests = [];
  let gridCells = [...meta.values()].reduce((total, sheet) => total + (sheet.gridProperties ? sheet.gridProperties.rowCount * sheet.gridProperties.columnCount : 0), 0);
  for (const [index, [key, table]] of Object.entries(schema).entries()) {
    const sheet = meta.get(table.title);
    if (!sheet?.gridProperties || !Number.isSafeInteger(sheet.gridProperties.rowCount) || sheet.gridProperties.rowCount < 1
      || !Number.isSafeInteger(sheet.gridProperties.columnCount) || sheet.gridProperties.columnCount < table.fields.length)
      throw new DomainError("Dimensões da tabela incompatíveis; nenhuma alteração foi preparada.", 409);
    const oldRows = current.valueRanges[index].values || [];
    checkHeader(oldRows, table);
    const rows = [
      table.fields,
      ...state[key].map((item) => table.fields.map((field) => item[field])),
    ];
    if (rows.length > sheet.gridProperties.rowCount) {
      gridCells += (rows.length - sheet.gridProperties.rowCount) * sheet.gridProperties.columnCount;
      requests.push({
        appendDimension: {
          sheetId: sheet.sheetId,
          dimension: "ROWS",
          length: rows.length - sheet.gridProperties.rowCount,
        },
      });
    }
    let run = null;
    for (let rowIndex = 0; rowIndex < Math.max(rows.length, oldRows.length); rowIndex++) {
      const values = table.fields.map((_, column) => ({ userEnteredValue: encode(rows[rowIndex]?.[column]) }));
      const same = values.every((value, column) => JSON.stringify(value.userEnteredValue) === JSON.stringify(encode(oldRows[rowIndex]?.[column])));
      if (same) { run = null; continue; }
      if (!run) {
        run = { start: { sheetId: sheet.sheetId, rowIndex, columnIndex: 0 }, rows: [], fields: "userEnteredValue" };
        requests.push({ updateCells: run });
      }
      run.rows.push({ values });
    }
  }
  if (!Number.isFinite(gridCells) || gridCells > MAX_GRID_CELLS)
    throw new DomainError("A planilha excederia 10 milhões de células. Nenhuma alteração foi enviada.", 413);
  if (new TextEncoder().encode(JSON.stringify({ requests })).byteLength > MAX_BATCH_BYTES)
    throw new DomainError("Lote acima do orçamento seguro de 1,8 MB. Reduza a quantidade por operação.", 413);
  return requests;
}

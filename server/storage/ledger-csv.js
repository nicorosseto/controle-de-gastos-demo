import { DomainError, validPeriod } from "../../src/domain/ledger.js";
import { readInstallment } from "../../src/domain/installments.js";

const csvCell = (value) => {
  let text = String(value ?? "");
  if (/^[\s]*[=+@-]/.test(text) || /^[\t\r\n]/.test(text)) text = "'" + text;
  return `"${text.replaceAll('"', '""')}"`;
};
const amount = (value) => value === null ? "" : `${value < 0 ? "-" : ""}${Math.trunc(Math.abs(value) / 100)},${String(Math.abs(value) % 100).padStart(2, "0")}`;
export function ledgerCsv(state, period) {
  if (period !== undefined && !validPeriod(period)) throw new DomainError("Período inválido.");
  const rows = state.entries.filter((row) => !row.deleted && (!period || row.period === period));
  const header = ["ID", "Mês", "Referência", "Tipo", "Categoria", "Descrição", "Valor BRL", "Situação", "Vencimento", "Data efetiva", "Incluir no saldo", "Observação", "Origem",
    "Parcela deste mês", "Total de parcelas", "Vínculo do parcelamento"];
  const values = rows.map((row) => {
    const installment = readInstallment(state, row.id);
    const origins = (state.importOrigins || []).filter((origin) => origin.entryId === row.id);
    return [
      row.id, row.period, row.reference, row.type,
      state.categories.find((category) => category.id === row.categoryId)?.name || "Sem categoria",
      row.description, amount(row.cents), row.status, row.due, row.effective, row.include ? "Sim" : "Não", row.notes,
      origins.map((origin) => `${origin.sheet}!${origin.cells.join(",")}`).join(" | "),
      installment?.number, installment?.total, installment?.seriesId,
    ];
  });
  return "\uFEFF" + [header, ...values].map((row) => row.map(csvCell).join(";")).join("\r\n");
}

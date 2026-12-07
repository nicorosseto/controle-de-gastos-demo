import { DomainError, previousMonth, validPeriod, normalizeName } from "./ledger.js";
import { readInstallment, installmentAlreadyInMonth } from "./installments.js";
export const isOneOff = (entry) => /\b(?:rescis[aã]o|recis[aã]o)\b/.test(normalizeName(entry.description));
export const copyMatchKey = (entry) => JSON.stringify([
  entry.type, entry.categoryId, normalizeName(entry.description), entry.cents,
]);

export function copiedSourceIds(state, period, activeOnly = true) {
  const activeIds = new Set(state.entries.filter((entry) => !entry.deleted && entry.period === period).map((entry) => entry.id));
  return state.operations.flatMap((operation) =>
    operation.result?.kind === "month-copy" && operation.result.targetPeriod === period
      ? operation.result.copies.filter((copy) => !activeOnly || activeIds.has(copy.id || copy.entry?.id)).map((copy) => copy.sourceId) : [],
  );
}
export function copyEntryFields(entry, targetPeriod) {
  let due = "";
  if (entry.due) {
    const [year, month] = targetPeriod.split("-").map(Number);
    const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
    due = `${targetPeriod}-${String(Math.min(Number(entry.due.slice(-2)), lastDay)).padStart(2, "0")}`;
  }
  const installment = entry.installment;
  return {
    type: entry.type, description: entry.description, cents: entry.cents,
    categoryId: entry.categoryId, include: entry.include, notes: entry.notes || "",
    isInvoice: !!entry.isInvoice, period: targetPeriod,
    reference: previousMonth(targetPeriod), due, effective: "",
    status: ["salario", "reserva"].includes(entry.type) ? "Previsto" : "Pendente",
    ...(installment && installment.number < installment.total && {
      installment: { ...installment, number: installment.number + 1 },
    }),
  };
}
export function planMonthCopy(state, input) {
  const { sourcePeriod, targetPeriod, entries, mode } = input;
  if (!validPeriod(targetPeriod) || sourcePeriod !== previousMonth(targetPeriod))
    throw new DomainError("A cópia deve vir do mês imediatamente anterior.");
  if (!Array.isArray(entries) || entries.length === 0 || entries.length > 200)
    throw new DomainError("Selecione de 1 a 200 lançamentos por cópia.");
  if (new Set(entries.map((e) => e?.id)).size !== entries.length)
    throw new DomainError("Há lançamentos repetidos na seleção.");
  const copied = new Set(mode === "replace" ? [] : copiedSourceIds(state, targetPeriod, mode !== undefined));
  const existing = new Set(mode === "merge" ? state.entries
    .filter((entry) => !entry.deleted && entry.period === targetPeriod && !readInstallment(state, entry.id))
    .map(copyMatchKey) : []);
  const selectedSeries = new Set();
  return entries.map((selection) => {
    const source = state.entries.find((e) => e.id === selection?.id && !e.deleted && e.period === sourcePeriod);
    if (!source || source.version !== selection.version)
      throw new DomainError("O mês anterior mudou. Reabra a prévia antes de copiar.", 409);
    if (isOneOff(source)) throw new DomainError("Rescisão é pontual e não pode ser copiada.");
    if (copied.has(source.id))
      throw new DomainError("Um item selecionado já foi copiado para este mês. Reabra a prévia.", 409);
    const installment = readInstallment(state, source.id);
    if (installment) {
      if (installment.number >= installment.total)
        throw new DomainError("Última parcela. O parcelamento já chegou ao fim.");
      if (selectedSeries.has(installment.seriesId) || (mode !== "replace" && installmentAlreadyInMonth(state, installment.seriesId, targetPeriod)))
        throw new DomainError("Já existe uma parcela deste parcelamento no mês de destino.", 409);
      selectedSeries.add(installment.seriesId);
    } else if (existing.has(copyMatchKey(source))) {
      throw new DomainError("Já existe um lançamento equivalente neste mês. Reabra a prévia.", 409);
    }
    return { source, fields: copyEntryFields({ ...source, installment }, targetPeriod) };
  });
}

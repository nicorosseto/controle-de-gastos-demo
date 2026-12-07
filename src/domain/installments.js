import { DomainError } from "./ledger.js";

export function readInstallment(state, entryId) {
  const row = state.installments?.find((item) => item.id === entryId);
  if (!row) return undefined;
  const { seriesId, number, total } = row;
  return { seriesId, number, total };
}

export function validateInstallment(input, previous, entry) {
  const value = input === undefined ? previous : input;
  if (value == null) return null;
  if (!["despesa", "extra"].includes(entry.type) || typeof value !== "object"
    || !Number.isSafeInteger(value.total) || !Number.isSafeInteger(value.number)
    || value.number < 1 || value.total < value.number)
    throw new DomainError("Informe parcelas inteiras e uma parcela atual entre 1 e o total, para uma despesa ou extra.");
  return { seriesId: previous?.seriesId ?? entry.id, number: value.number, total: value.total };
}

export function installmentAlreadyInMonth(state, seriesId, period, exceptId) {
  return (state.installments || []).some((row) => row.seriesId === seriesId && row.id !== exceptId
    && state.entries.some((entry) => entry.id === row.id && !entry.deleted && entry.period === period));
}

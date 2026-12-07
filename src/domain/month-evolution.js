import { summarize } from "./summary.js";
import { shiftMonth } from "../preview/fixtures.js";

export const evolutionWindows = [3, 6, 13];

export function evolutionPeriods(end, count) {
  return Array.from({ length: count }, (_, index) => shiftMonth(end, index + 1 - count));
}

export function monthEvolution(entries, periods) {
  const months = new Map(periods.map((period) => [period, []]));
  for (const entry of entries) {
    if (entry.include && !entry.deleted && Number.isSafeInteger(entry.cents))
      months.get(entry.period)?.push(entry);
  }
  return [...months].map(([period, rows]) => {
    const { salary, salaryForecast, reserve, reserveForecast, expenses, paid, pending, without, withReserve } = summarize(rows, period);
    const groups = new Map();
    for (const entry of rows) {
      if (!["despesa", "extra"].includes(entry.type)) continue;
      const id = entry.categoryId ? `id:${entry.categoryId}` : `nome:${entry.category || "Sem categoria"}`;
      if (!groups.has(id)) groups.set(id, []);
      groups.get(id).push(entry);
    }
    const categories = [...groups].map(([id, items]) => {
      const { expenses, paid, pending } = summarize(items, period);
      return { id, name: items[0].category || "Sem categoria", expenses, paid, pending };
    });
    return {
      period, hasData: rows.length > 0,
      salaryReceived: salary - salaryForecast,
      allReceived: salary - salaryForecast + reserve - reserveForecast,
      expenses, paid, pending, projectedSalary: without, projectedTotal: withReserve,
      categories,
    };
  });
}

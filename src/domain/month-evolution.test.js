import { expect, it } from "vitest";
import { evolutionPeriods, monthEvolution } from "./month-evolution.js";

it("separa o mês financeiro, recebido e projetado sem contar exclusões e itens fora do saldo", () => {
  const end = "2026-12";
  const base = { period: end, include: true, category: "Casa", categoryId: "casa" };
  const months = monthEvolution([
    { ...base, type: "salario", cents: 300000, status: "Recebido" },
    { ...base, type: "reserva", cents: 20000, status: "Previsto" },
    { ...base, type: "reserva", cents: 12000, status: "Recebido" },
    { ...base, type: "despesa", cents: 80000, status: "Pago", reference: "2026-11" },
    { ...base, type: "extra", cents: 9000, status: "Pendente" },
    { ...base, type: "extra", cents: 9000, status: "Pago", deleted: true },
    { ...base, type: "extra", cents: 9000, status: "Pago", include: false },
  ], evolutionPeriods(end, 3));
  expect(months.slice(0, 2).map(({ hasData }) => hasData)).toEqual([false, false]);
  expect(months[2]).toMatchObject({
    period: end, hasData: true, salaryReceived: 300000, allReceived: 312000,
    expenses: 89000, paid: 80000, pending: 9000, projectedSalary: 211000, projectedTotal: 243000,
    categories: [{ name: "Casa", expenses: 89000, paid: 80000, pending: 9000 }],
  });
});

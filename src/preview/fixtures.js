// Exclusivamente fictício. Contrato de demonstração; não é persistência do MVP.
export const PERIOD = "2026-11";
const record = (id, description, type, cents, status, category, day) => ({
  id,
  description,
  type,
  cents,
  status,
  category,
  period: PERIOD,
  due: day ? `${PERIOD}-${day}` : "",
  include: true,
});
export const fixtures = [
  record("1", "Salário do mês", "salario", 300000, "Recebido", "Renda", null),
  record(
    "2",
    "Serviço eventual",
    "reserva",
    30000,
    "Recebido",
    "Renda extra",
    null,
  ),
  record(
    "3",
    "Venda de item usado",
    "reserva",
    10000,
    "Previsto",
    "Renda extra",
    null,
  ),
  record("4", "Moradia", "despesa", 100000, "Pago", "Casa", "05"),
  record(
    "5",
    "Fatura do cartão",
    "despesa",
    70000,
    "Pendente",
    "Dia a dia",
    "20",
  ),
  record("6", "Passeio", "extra", 10000, "Pago", "Lazer", "08"),
  record("7", "Presente", "extra", 5000, "Pendente", "Lazer", "25"),
];
export const types = {
  despesa: "Despesa",
  extra: "Gasto extra",
  salario: "Salário",
  reserva: "Ganho da reserva",
};
export const money = (cents) =>
  cents === null ? "Sem valor" : new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(
    cents / 100,
  );
export function monthLabel(period) {
  return new Intl.DateTimeFormat("pt-BR", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${period}-01T12:00:00Z`));
}
export function shiftMonth(period, delta) {
  const [year, month] = period.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1 + delta, 1))
    .toISOString()
    .slice(0, 7);
}
export function previewMonth(period) {
  if (!["2026-10", PERIOD, "2026-12"].includes(period)) return null;
  return {
    reference: shiftMonth(period, -1),
    repasses: [{ id: "repasse-ficticio", entryIds: ["5", "6"] }],
  };
}
export async function loadPreview(scenario, period = PERIOD) {
  await new Promise((resolve) => setTimeout(resolve, 200));
  if (scenario === "erro")
    throw new Error("Não foi possível carregar a demonstração.");
  if (scenario === "vazio" || !previewMonth(period)) return [];
  const items = structuredClone(fixtures);
  items[2].description = "Rescisão fictícia";
  if (scenario === "falta")
    items.push(
      record(
        "8",
        "Reparo imprevisto",
        "extra",
        200000,
        "Pendente",
        "Casa",
        "28",
      ),
    );
  if (period === PERIOD) return items;
  return items.map((item) => ({
    ...item,
    period,
    due: item.due ? period + item.due.slice(7) : "",
    cents: item.type === "salario" ? item.cents + (period === "2026-10" ? 20000 : 30000) : item.cents,
  }));
}
export const groupDefaultName = "Grupo de transferência";

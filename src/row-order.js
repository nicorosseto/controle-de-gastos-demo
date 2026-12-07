export const rowOrders = {
  original: "Ordem do mês",
  pending: "Pendentes primeiro",
  high: "Maior valor",
  low: "Menor valor",
  due: "Vencimento mais próximo",
  name: "Descrição de A a Z",
  manual: "Ordem livre",
};

export function savedOrder(key) {
  try { return JSON.parse(localStorage.getItem(key)) || {}; }
  catch { return {}; }
}

export function orderableEntry(entry) {
  return {
    id: `entry:${entry.id}`, entry, name: entry.description, cents: entry.cents, due: entry.due,
    pending: ["Pendente", "Previsto"].includes(entry.status),
  };
}

export function rowStatusClass(entry) {
  return ["Pago", "Recebido"].includes(entry.status) ? "row-settled" : "row-pending";
}

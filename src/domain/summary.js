// Indicadores do mês conforme PRD 1.1; centavos inteiros.
export function summarize(items, period) {
  const relevant = items.filter(
    (item) =>
      item.period === period &&
      item.include &&
      item.cents !== null &&
      !item.deleted,
  );
  const sum = (types, statuses) =>
    relevant
      .filter(
        (item) =>
          types.includes(item.type) &&
          (!statuses || statuses.includes(item.status)),
      )
      .reduce((total, item) => {
        const next = total + item.cents;
        if (!Number.isSafeInteger(next))
          throw new RangeError("Total excede a precisão segura em centavos.");
        return next;
      }, 0);
  const salary = sum(["salario"]);
  const reserve = sum(["reserva"]);
  const expenses = sum(["despesa", "extra"]);
  const paid = sum(["despesa", "extra"], ["Pago"]);
  const received = sum(["salario"], ["Recebido"]);
  const reserveReceived = sum(["reserva"], ["Recebido"]);
  for (const value of [
    salary + reserve,
    salary + reserve - expenses,
    received + reserveReceived,
  ])
    if (!Number.isSafeInteger(value))
      throw new RangeError("Total excede a precisão segura em centavos.");
  return {
    salary,
    reserve,
    expenses,
    paid,
    pending: expenses - paid,
    regularPending: sum(["despesa"], ["Pendente"]),
    reserveForecast: sum(["reserva"], ["Previsto"]),
    salaryForecast: sum(["salario"], ["Previsto"]),
    without: salary - expenses,
    withReserve: salary + reserve - expenses,
    realized: received - paid,
    realizedReserve: received + reserveReceived - paid,
  };
}

import { ArrowDownRight, ArrowRight, ArrowUpRight } from "lucide-react";
import EntryList from "./EntryList.jsx";
import { money } from "../preview/fixtures.js";

export function Balance({ value, reserve }) {
  return (
    <article className={`balance ${reserve ? "reserve" : ""}`}>
      <p>Saldo do mês {reserve ? "com" : "sem"} reserva</p>
      <strong className={value < 0 ? "negative" : ""}>{money(value)}</strong>
      <span className={value < 0 ? "balance-note negative" : "balance-note"}>
        {value < 0 ? <ArrowDownRight size={16} /> : <ArrowUpRight size={16} />}
        {value < 0
          ? `Faltam ${money(-value)} para cobrir as contas`
          : `Sobram ${money(value)} para gastar`}
      </span>
    </article>
  );
}

export function MonthSummary({ summary, onPending }) {
  return (
    <>
      <section className="panel-overview" aria-label="Resumo do mês">
        <article className="panel-indicator">
          <h3>Disponível agora</h3>
          <strong className={summary.realizedReserve < 0 ? "negative" : ""}>
            {money(summary.realizedReserve)}
          </strong>
          <p>Recebido menos pago, com reserva</p>
        </article>
        <button type="button" className="panel-indicator panel-pending" onClick={onPending}>
          <span>A pagar <ArrowRight size={16} aria-hidden="true" /></span>
          <strong>{money(summary.pending)}</strong>
          <small>Contas: {money(summary.regularPending)} · extras: {money(summary.pending - summary.regularPending)}</small>
        </button>
        <article className="panel-indicator panel-projection">
          <h3>{summary.withReserve < 0 ? "Falta prevista" : "Sobra prevista"}</h3>
          <strong className={summary.withReserve < 0 ? "negative" : ""}>{money(summary.withReserve)}</strong>
          <small>Saldo do mês com reserva</small>
        </article>
      </section>
      {summary.withReserve < 0 && <p className="muted panel-deficit">Faltam {money(-summary.withReserve)} para cobrir as contas</p>}
      <details className="panel-breakdown">
        <summary>Detalhar saldos e totais</summary>
        <div className="panel-breakdown-grid">
          <Balance value={summary.without} />
          <dl>
            <div><dt>Salário</dt><dd>{money(summary.salary)} <small>· {money(summary.salaryForecast)} previsto</small></dd></div>
            <div><dt>Ganhos da reserva</dt><dd>{money(summary.reserve)} <small>· {money(summary.reserveForecast)} previsto</small></dd></div>
            <div><dt>Total de saídas</dt><dd>{money(summary.expenses)}</dd></div>
            <div><dt>Já pago</dt><dd>{money(summary.paid)}</dd></div>
            <div><dt>Disponível agora sem reserva</dt><dd>{money(summary.realized)}</dd></div>
          </dl>
        </div>
        <p className="muted">Os saldos consideram entradas recebidas e previstas e gastos pagos e pendentes do mês.</p>
      </details>
    </>
  );
}

export default function MonthPanel({ summary, entries, repasses, onManageTransfer, writeDisabled, entryActions, onPending, inlineType, onStart, inlineForm, subject, iconChoices, period }) {
  return (
    <div className="month-panel">
      <MonthSummary summary={summary} onPending={onPending} />
      <section className="panel-movements" aria-labelledby="panel-movements">
        <EntryList
          panel
          subject={subject}
          iconChoices={iconChoices}
          items={entries}
          {...entryActions}
          inlineType={inlineType}
          onStart={onStart}
          inlineForm={inlineForm}
          period={period} transferGroups={repasses} onManageTransfer={onManageTransfer} writeDisabled={writeDisabled}
        />
      </section>
    </div>
  );
}

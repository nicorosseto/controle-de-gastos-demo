import { useEffect, useState } from "react";
import { apiRequest } from "../api.js";
import { evolutionPeriods, evolutionWindows, monthEvolution } from "../domain/month-evolution.js";
import { loadPreview, money, monthLabel, shiftMonth } from "../preview/fixtures.js";

const shortMonth = new Intl.DateTimeFormat("pt-BR", { month: "short", year: "2-digit", timeZone: "UTC" });
const shortLabel = (period) => shortMonth.format(new Date(`${period}-01T12:00:00Z`));
const series = {
  salary: { received: "salaryReceived", projected: "projectedSalary", label: "Salário recebido" },
  all: { received: "allReceived", projected: "projectedTotal", label: "Receitas recebidas" },
};

function Chart({ months, view, selected, onSelect }) {
  const step = 76;
  const width = step * months.length;
  const height = 188;
  const values = months.filter(({ hasData }) => hasData)
    .flatMap((month) => [month[view.received], month.expenses, month[view.projected]]);
  const min = Math.min(0, ...values);
  const max = Math.max(1, ...values);
  const y = (value) => 10 + (height - 20) * (max - value) / (max - min);
  const x = (index) => (index + .5) * step;
  function line(key) {
    return months.map((month, index) => !month.hasData ? ""
      : `${months[index - 1]?.hasData ? "L" : "M"}${x(index)},${y(month[key])}`).join(" ");
  }
  return <>
    <ul className="evolution-legend">
      <li><span className="evolution-key expense-key" /> Gastos totais</li>
      <li><span className="evolution-key income-key" /> {view.label}</li>
      <li><span className="evolution-key forecast-key" /> Saldo projetado</li>
    </ul>
    <div className="evolution-scroll" role="region" tabIndex={0} aria-label="Gráfico de evolução mensal e seleção de meses">
      <div className="evolution-plot" style={{ minWidth: width }}>
        <svg aria-hidden="true" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none">
          <line x1={0} y1={y(0)} x2={width} y2={y(0)} className="evolution-zero" />
          {months.map((month, index) => month.hasData && (
            <rect key={month.period} x={x(index) - 14} y={Math.min(y(month.expenses), y(0))}
              width="28" height={Math.abs(y(0) - y(month.expenses))} rx="3" className="evolution-bar" />
          ))}
          <path d={line(view.received)} className="evolution-income" />
          <path d={line(view.projected)} className="evolution-forecast" />
          {months.map((month, index) => month.hasData && <g key={month.period}>
            <circle cx={x(index)} cy={y(month[view.received])} r="4" className="evolution-income-point" />
            <circle cx={x(index)} cy={y(month[view.projected])} r="4" className="evolution-forecast-point" />
          </g>)}
        </svg>
        <div className="evolution-months" style={{ gridTemplateColumns: `repeat(${months.length}, minmax(0, 1fr))` }}>
          {months.map(({ period, hasData }) => <button type="button" key={period} className="secondary"
            aria-label={`${monthLabel(period)}${hasData ? "" : ", sem lançamentos no saldo"}`}
            aria-pressed={selected === period} onClick={() => onSelect(period)}>
            {shortLabel(period)}{!hasData && <small>Sem dados</small>}
          </button>)}
        </div>
      </div>
    </div>
  </>;
}

export default function MonthEvolution({ backend, onExpired, period, onBack, onPeriodChange }) {
  const [count, setCount] = useState(13);
  const [basis, setBasis] = useState("all");
  const [selection, setSelection] = useState({ month: "", category: "" });
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState(null);
  const request = `${period}:${count}:${attempt}`;
  useEffect(() => {
    let active = true;
    const load = backend
      ? apiRequest(`/api/evolucao/${period}/${count}`)
      : Promise.all(evolutionPeriods(period, count).map((month) => loadPreview("sobra", month)))
        .then((rows) => ({ months: monthEvolution(rows.flat(), evolutionPeriods(period, count)) }));
    load.then((data) => {
      if (active) setResult({ request, data });
    }).catch((error) => {
      if (!active) return;
      if (error.status === 401) onExpired?.();
      setResult({ request, error: error.message });
    });
    return () => { active = false; };
  }, [backend, onExpired, period, count, request]);
  const current = result?.request === request ? result : null;
  const months = current?.data?.months ?? [];
  const view = series[basis];
  const selectedMonth = months.find((month) => month.period === selection.month);
  const categories = [...new Map((selectedMonth ? selectedMonth.categories : months.flatMap((month) => month.categories))
    .map(({ id, name }) => [id, name])).entries()].sort((a, b) => a[1].localeCompare(b[1], "pt-BR"));
  const categoryRows = (selectedMonth ? [selectedMonth] : months).flatMap((month) =>
    month.categories.filter(({ id }) => !selection.category || selection.category === id)
      .map((category) => ({ ...category, period: month.period })));
  function selectMonth(month) {
    setSelection((previous) => ({ month: previous.month === month ? "" : month, category: "" }));
  }
  return <div className="p26-panel">
    <main id="conteudo" className="evolution-main">
      <header className="panel-period evolution-header">
        <div>
          <p>Controle de Gastos{!backend && " · Dados fictícios"}</p>
          <h1 className="period-title">Evolução mensal</h1>
          <p className="panel-reference">Até {monthLabel(period)}</p>
        </div>
        <button type="button" className="secondary" onClick={onBack}>Voltar ao painel</button>
      </header>
      <div className="evolution-controls">
        <label>Mês final <select value={period} onChange={(event) => onPeriodChange(event.target.value)}>
          {Array.from({ length: 25 }, (_, i) => shiftMonth(period, i - 12)).map((month) =>
            <option key={month} value={month}>{monthLabel(month)}</option>)}
        </select></label>
        <label>Período <select value={count} onChange={(event) => {
          setCount(Number(event.target.value));
          setSelection({ month: "", category: "" });
        }}>{evolutionWindows.map((value) => <option key={value} value={value}>{value} meses</option>)}</select></label>
        <label>Visão <select value={basis} onChange={(event) => setBasis(event.target.value)}>
          <option value="all">Todas as receitas e gastos</option>
          <option value="salary">Salário e gastos</option>
        </select></label>
      </div>
      {!current && <p role="status">Carregando evolução mensal…</p>}
      {current?.error && <div className="notice error" role="alert">
        <p>{current.error}</p><button type="button" className="secondary" onClick={() => setAttempt((value) => value + 1)}>Tentar novamente</button>
      </div>}
      {current?.data && <>
        {current.data.storageWarnings?.map((warning) => <p className="notice warning" key={warning}>{warning}</p>)}
        {!months.some((month) => month.hasData) ? <p role="status">Nenhum lançamento incluído no saldo neste período.</p> : <>
          <section className="evolution-card" aria-labelledby="evolution-chart">
            <h2 id="evolution-chart">Comparação por mês</h2>
            <p className="muted">Gastos totais incluem pagos e pendentes. Saldo projetado inclui entradas previstas da visão selecionada.</p>
            <Chart months={months} view={view} selected={selection.month} onSelect={selectMonth} />
            <details className="panel-breakdown">
              <summary>Ver valores por mês</summary>
              <div className="evolution-table-wrap">
                <table>
                  <thead><tr><th scope="col">Mês</th><th scope="col">{view.label}</th><th scope="col">Gastos totais</th><th scope="col">Saldo projetado</th></tr></thead>
                  <tbody>{months.map((month) => <tr key={month.period}>
                    <th scope="row"><button className="text-button" type="button" aria-pressed={selection.month === month.period}
                      onClick={() => selectMonth(month.period)}>{monthLabel(month.period)}</button></th>
                    {month.hasData ? <><td>{money(month[view.received])}</td><td>{money(month.expenses)}</td><td>{money(month[view.projected])}</td></>
                      : <td colSpan={3}>Sem lançamentos no saldo</td>}
                  </tr>)}</tbody>
                </table>
              </div>
            </details>
          </section>
          <section className="evolution-card" aria-labelledby="evolution-detail">
            <div className="evolution-detail-heading">
              <h2 id="evolution-detail">{selectedMonth ? `Gastos de ${monthLabel(selectedMonth.period)}` : "Gastos por categoria"}</h2>
              {(selection.month || selection.category) && <button type="button" className="secondary"
                onClick={() => setSelection({ month: "", category: "" })}>Limpar seleção</button>}
            </div>
            {categories.length > 0 && <label>Categoria <select value={selection.category}
              onChange={(event) => setSelection((previous) => ({ ...previous, category: event.target.value }))}>
              <option value="">Todas as categorias</option>
              {categories.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </select></label>}
            {!categoryRows.length ? <p>Sem gastos neste recorte.</p> : <div className="evolution-table-wrap">
              <table>
                <thead><tr>{!selectedMonth && <th scope="col">Mês</th>}<th scope="col">Categoria</th>
                  <th scope="col">Pago</th><th scope="col">Pendente</th><th scope="col">Total</th></tr></thead>
                <tbody>{categoryRows.map((row) => <tr key={`${row.period}:${row.id}`}>
                  {!selectedMonth && <td>{shortLabel(row.period)}</td>}
                  <th scope="row"><button type="button" className="text-button" aria-pressed={selection.category === row.id}
                    onClick={() => setSelection((previous) => ({ ...previous, category: previous.category === row.id ? "" : row.id }))}>
                    {row.name}
                  </button></th>
                  <td>{money(row.paid)}</td><td>{money(row.pending)}</td><td>{money(row.expenses)}</td>
                </tr>)}</tbody>
              </table>
            </div>}
          </section>
        </>}
      </>}
    </main>
  </div>;
}

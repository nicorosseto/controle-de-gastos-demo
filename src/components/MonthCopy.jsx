import { useEffect, useState } from "react";
import { apiRequest } from "../api.js";
import { previousMonth } from "../domain/ledger.js";
import { copyEntryFields, copyMatchKey, isOneOff } from "../domain/month-copy.js";
import { money, monthLabel, types } from "../preview/fixtures.js";
import { useMonthMutation } from "./useMonthMutation.js";

const eligibleIds = (rows) => rows.filter((entry) => !entry.reason).slice(0, 200).map((entry) => entry.id);

function reviewRows(source, target, mode) {
  const copied = new Set(target.copiedSourceIds || []);
  const existingSeries = new Set(target.entries.map((entry) => entry.installment?.seriesId));
  const existingEntries = new Set(target.entries.filter((entry) => !entry.installment).map(copyMatchKey));
  const activeCategories = new Set(source.categories.filter((category) => !category.archived).map((category) => category.id));
  return source.entries.map((entry) => {
    let reason = "";
    if (isOneOff(entry)) reason = "Entrada pontual: não copiar rescisão.";
    else if (entry.installment && entry.installment.number >= entry.installment.total) reason = "Última parcela: o parcelamento terminou.";
    else if (!activeCategories.has(entry.categoryId)) reason = "Categoria indisponível: revise antes de copiar.";
    else if (!Number.isSafeInteger(entry.cents) || entry.cents <= 0) reason = "Valor precisa de revisão antes da cópia.";
    else if (mode === "merge") {
      if (copied.has(entry.id)) reason = "Já copiado para este mês.";
      else if (entry.installment && existingSeries.has(entry.installment.seriesId)) reason = "Já existe uma parcela desse parcelamento neste mês.";
      else if (!entry.installment && existingEntries.has(copyMatchKey(entry))) reason = "Já existe um lançamento equivalente neste mês.";
    }
    return { ...entry, reason };
  });
}

export default function MonthCopy({ period, backend, onExpired, onCopied }) {
  const [review, setReview] = useState(null);
  const [mode, setMode] = useState("");
  const [selected, setSelected] = useState([]);
  const [loadError, setLoadError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const previous = previousMonth(period);
  const mutation = useMonthMutation({ path: "/api/month-copy", backend, onExpired, onSuccess: onCopied });
  useEffect(() => {
    let active = true;
    Promise.all([
      apiRequest(`/api/month/${previous}`),
      apiRequest(`/api/month/${period}`),
    ]).then(([source, target]) => {
      if (!active) return;
      setReview({ source, target });
      if (!target.entries.length) {
        setMode("merge");
        setSelected(eligibleIds(reviewRows(source, target, "merge")));
      }
    }).catch((failure) => {
      if (!active) return;
      setLoadError(failure.message);
      if (failure.status === 401) onExpired?.();
    });
    return () => { active = false; };
  }, [previous, period, attempt, onExpired]);

  if (!review) return <div className="entry-form">
    {loadError ? <><p role="alert" className="notice error">{loadError}</p><button className="secondary" onClick={() => { setLoadError(""); setAttempt((value) => value + 1); }}>Tentar carregar novamente</button></>
      : <p role="status">Carregando o mês anterior para revisão…</p>}
  </div>;

  const { source, target } = review;
  const rows = mode ? reviewRows(source, target, mode) : [];
  const locked = mutation.busy || mutation.uncertain || mutation.stale;
  const destination = monthLabel(period);
  function chooseMode(value) {
    setMode(value);
    setSelected(eligibleIds(reviewRows(source, target, value)));
  }
  function copy(event) {
    event.preventDefault();
    if (!mode || !selected.length || mutation.busy || mutation.stale || backend.writeEnabled === false) return;
    void mutation.submit({ sourcePeriod: previous, targetPeriod: period, snapshot: target.snapshot, mode,
      ...(mode === "replace" && { confirm: true }),
      entries: rows.filter((entry) => selected.includes(entry.id)).map(({ id, version }) => ({ id, version })),
    });
  }

  return <form className="entry-form" aria-busy={mutation.busy} onSubmit={copy}>
    <p>De <strong>{monthLabel(previous)}</strong> para <strong>{destination}</strong>.</p>
    {target.entries.length > 0 && source.entries.length > 0 && <fieldset className="month-copy-modes" disabled={locked}>
      <legend>O que fazer com os lançamentos de {destination}?</legend>
      <label><input type="radio" name="copy-mode" checked={mode === "merge"} onChange={() => chooseMode("merge")} />
        <span><strong>Manter e mesclar</strong><small>Preserva o mês atual e inclui os lançamentos que ainda não existem.</small></span>
      </label>
      <label><input type="radio" name="copy-mode" checked={mode === "replace"} onChange={() => chooseMode("replace")} />
        <span><strong>Apagar e substituir</strong><small>Exclui todos os lançamentos do mês atual e copia os selecionados do mês anterior.</small></span>
      </label>
    </fieldset>}
    {mode === "replace" && <p className="notice warning"><strong>Esta ação apaga todos os {target.entries.length} lançamentos de {destination}.</strong> A exclusão é definitiva no app. O mês anterior será preservado.</p>}
    {source.entries.length === 0 && <p role="status">O mês anterior não tem lançamentos para copiar.</p>}
    {rows.length > 0 && <>
      <p className="muted">Desmarque o que não deve repetir. Despesas e extras ficam Pendentes; salário e ganhos da reserva ficam Previstos. Datas de pagamento efetivo são limpas.</p>
      <p className="muted">Mês de pagamento: {destination}. Referência: {monthLabel(previous)}. Vencimentos acompanham o novo mês; dias inexistentes passam para o último dia válido.</p>
      <div className="copy-selection-actions">
        <button type="button" className="secondary" disabled={locked} onClick={() => setSelected(eligibleIds(rows))}>Selecionar todos</button>
        <button type="button" className="secondary" disabled={locked} onClick={() => setSelected([])}>Desmarcar todos</button>
      </div>
      <p className="muted small">Até 200 lançamentos por vez. {mode === "merge" && "Itens já copiados e equivalentes não serão duplicados."}</p>
      <div className="copy-preview">
        {rows.map((entry) => {
          const fields = copyEntryFields(entry, period);
          return <label className="copy-preview-item" key={entry.id}>
            <input type="checkbox" checked={selected.includes(entry.id)} disabled={locked || !!entry.reason || (selected.length >= 200 && !selected.includes(entry.id))}
              onChange={(event) => setSelected((items) => event.target.checked ? [...items, entry.id] : items.filter((id) => id !== entry.id))} />
            <span><strong>{entry.description}</strong><small>{types[fields.type]} · {money(entry.cents)} · {fields.status}</small>
              {entry.installment && <small>Parcela {entry.installment.number}/{entry.installment.total}
                {!entry.reason && fields.installment && ` → ${fields.installment.number}/${fields.installment.total}`}</small>}
              <small>{entry.reason || `Vencimento: ${fields.due ? fields.due.split("-").reverse().join("/") : "sem vencimento"}`}</small></span>
          </label>;
        })}
      </div>
    </>}
    {mutation.error && <p role="alert" className="notice error">{mutation.error}</p>}
    {backend.writeEnabled === false && <p className="notice warning">A gravação está desligada neste ambiente.</p>}
    <button className={mode === "replace" ? "danger" : "primary"} type="submit" disabled={mutation.busy || mutation.stale || selected.length === 0 || backend.writeEnabled === false}>
      {mutation.busy ? "Aguardando confirmação…" : mutation.uncertain ? "Conferir tentativa anterior"
        : `${mode === "replace" ? "Apagar e copiar" : "Confirmar cópia de"} ${selected.length} lançamento${selected.length === 1 ? "" : "s"}`}
    </button>
  </form>;
}

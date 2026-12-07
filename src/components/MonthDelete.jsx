import { useEffect, useState } from "react";
import { apiRequest } from "../api.js";
import { money, monthLabel, types } from "../preview/fixtures.js";
import { useMonthMutation } from "./useMonthMutation.js";

const groups = [
  ["Recebimentos", ["salario", "reserva"]],
  ["Contas do mês", ["despesa"]],
  ["Gastos extras", ["extra"]],
];

export default function MonthDelete({ period, mode, backend, onExpired, onDeleted, onCancel }) {
  const [review, setReview] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [selected, setSelected] = useState([]);
  const [confirmSelection, setConfirmSelection] = useState(false);
  const mutation = useMonthMutation({ path: `/api/entries/month/${period}/delete`, backend, onExpired, onSuccess: onDeleted });
  useEffect(() => {
    let active = true;
    apiRequest(`/api/month/${period}`).then((data) => {
      if (active) setReview(data);
    }).catch((failure) => {
      if (!active) return;
      setLoadError(failure.message);
      if (failure.status === 401) onExpired?.();
    });
    return () => { active = false; };
  }, [onExpired, period]);
  if (!review) return <div className="entry-form">
    {loadError ? <p className="notice error" role="alert">{loadError} Feche o painel e tente novamente.</p>
      : <p role="status">Carregando os lançamentos do mês…</p>}
  </div>;
  const { entries, snapshot } = review;
  const all = mode === "all";
  const count = all ? entries.length : selected.length;
  const confirming = all || confirmSelection;

  function submit(event) {
    event.preventDefault();
    if (!count || mutation.busy || mutation.stale) return;
    if (!confirming) {
      setConfirmSelection(true);
      return;
    }
    void mutation.submit({ mode, snapshot, confirm: true, ...(!all && { ids: selected }) });
  }

  return <form className="entry-form" aria-busy={mutation.busy} onSubmit={submit}>
    <p>Mês selecionado: <strong>{monthLabel(period)}</strong>.</p>
    {!entries.length ? <p role="status">Este mês já está sem lançamentos.</p>
      : confirming ? <p className="notice error" role="alert">
      <strong>{all ? `Todos os ${count} lançamentos deste mês serão apagados.`
        : `${count} ${count === 1 ? "lançamento selecionado será apagado" : "lançamentos selecionados serão apagados"}.`}</strong>{" "}
      Não é possível reverter esta ação no aplicativo. Os outros meses serão preservados.
    </p> : <>
      <p>Marque os lançamentos que deseja excluir.</p>
      {groups.map(([label, kinds]) => {
        const rows = entries.filter((entry) => kinds.includes(entry.type));
        return rows.length > 0 && <fieldset className="selection-group" key={label}>
          <legend>{label}</legend>
          <div className="copy-preview">
            {rows.map((entry) => <label className="copy-preview-item" key={entry.id}>
              <input type="checkbox" checked={selected.includes(entry.id)} onChange={(event) =>
                setSelected((ids) => event.target.checked ? [...ids, entry.id] : ids.filter((id) => id !== entry.id))} />
              <span><strong>{entry.description}</strong><small>{types[entry.type]} · {money(entry.cents)} · {entry.status}</small></span>
            </label>)}
          </div>
        </fieldset>;
      })}
    </>}
    {mutation.error && <p role="alert" className="notice error">{mutation.error}</p>}
    <div className="copy-selection-actions">
      <button type="button" className="secondary" disabled={mutation.busy} onClick={() => {
        if (confirmSelection && !mutation.uncertain && !mutation.stale) setConfirmSelection(false);
        else onCancel();
      }}>{confirmSelection && !mutation.uncertain && !mutation.stale ? "Voltar à seleção" : "Cancelar"}</button>
      <button type="submit" className={confirming ? "danger" : "primary"} disabled={!count || mutation.busy || mutation.stale}>
        {mutation.busy ? "Aguardando confirmação…" : mutation.uncertain ? "Conferir tentativa anterior"
          : all ? "Apagar todos os lançamentos do mês" : confirming ? "Confirmar exclusão" : `Revisar exclusão (${count})`}
      </button>
    </div>
  </form>;
}

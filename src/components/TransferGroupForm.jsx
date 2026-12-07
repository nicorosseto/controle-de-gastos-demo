import { useEffect, useRef, useState } from "react";
import { apiRequest } from "../api.js";
import { isTransferExpense } from "../domain/ledger.js";
import { groupDefaultName, money, monthLabel, types } from "../preview/fixtures.js";
import { useMonthMutation } from "./useMonthMutation.js";

export default function TransferGroupForm({ period, groupId, backend, onExpired, onSaved, onCancel }) {
  const [review, setReview] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [name, setName] = useState("");
  const [selected, setSelected] = useState([]);
  const [confirming, setConfirming] = useState(false);
  const confirmationFocus = useRef(null);
  const mutation = useMonthMutation({ path: `/api/repasses/${period}`, backend, onExpired, onSuccess: onSaved });

  useEffect(() => {
    let active = true;
    apiRequest(`/api/month/${period}`).then((data) => {
      if (!active) return;
      const group = data.repasses.find((item) => item.id === groupId);
      if (groupId && !group) {
        setLoadError("O grupo mudou. Feche o painel e abra novamente.");
        return;
      }
      const expenses = data.entries.filter(isTransferExpense);
      setReview({ expenses, snapshot: data.transferSnapshot, savedName: group?.name || groupDefaultName });
      setName(group ? group.name || groupDefaultName : "");
      setSelected(expenses.filter((entry) => group?.entryIds.includes(entry.id)).map((entry) => entry.id));
    }).catch((failure) => {
      if (!active) return;
      setLoadError(failure.message);
      if (failure.status === 401) onExpired?.();
    });
    return () => { active = false; };
  }, [groupId, onExpired, period]);

  useEffect(() => { confirmationFocus.current?.focus(); }, [confirming]);

  if (!review) return <div className="entry-form">
    {loadError ? <p className="notice error" role="alert">{loadError}</p>
      : <p role="status">Carregando as despesas do mês…</p>}
  </div>;

  const { expenses, snapshot, savedName } = review;
  const locked = mutation.busy || mutation.uncertain || mutation.stale;
  if (confirming) return <div className="entry-form" aria-busy={mutation.busy}>
    <p className="notice error">
      Excluir <strong>{savedName}</strong> de <strong>{monthLabel(period)}</strong>?
      As despesas vinculadas continuam no mês e os totais ficam iguais.
    </p>
    {mutation.error && <p className="notice error" role="alert">{mutation.error}</p>}
    <div className="copy-selection-actions">
      <button ref={confirmationFocus} type="button" className="secondary" disabled={mutation.busy || mutation.uncertain}
        onClick={() => setConfirming(false)}>Voltar à edição</button>
      <button type="button" className="danger" disabled={mutation.busy || mutation.stale}
        onClick={() => void mutation.submit({ groupId, snapshot, confirm: true }, "DELETE")}>
        {mutation.busy ? "Excluindo grupo…" : mutation.uncertain ? "Conferir tentativa anterior" : "Confirmar exclusão do grupo"}
      </button>
    </div>
  </div>;

  const canSave = !!name.trim() && (groupId || selected.length > 0) && !mutation.busy && !mutation.stale;
  const subtotal = expenses.filter((entry) => selected.includes(entry.id)).reduce((total, entry) => total + (entry.cents ?? 0), 0);
  return <form className="entry-form" aria-busy={mutation.busy} onSubmit={(event) => {
    event.preventDefault();
    if (canSave) void mutation.submit({ groupId, name: name.trim(), entryIds: selected, snapshot });
  }}>
    <p>Mês selecionado: <strong>{monthLabel(period)}</strong>. O grupo é informativo e os totais do mês continuam iguais.</p>
    <label>Nome do grupo
      <input type="text" required maxLength={60} value={name} disabled={locked} onChange={(event) => setName(event.target.value)} />
    </label>
    {expenses.length > 0 ? <fieldset className="selection-group" disabled={locked}>
      <legend>Despesas do grupo</legend>
      <div className="copy-preview">
        {expenses.map((entry) => <label className="copy-preview-item" key={entry.id}>
          <input type="checkbox" checked={selected.includes(entry.id)} disabled={selected.length >= 200 && !selected.includes(entry.id)}
            onChange={(event) => setSelected((ids) => event.target.checked ? [...ids, entry.id] : ids.filter((id) => id !== entry.id))} />
          <span><strong>{entry.description}</strong><small>{types[entry.type]} · {money(entry.cents)} · {entry.status}</small></span>
        </label>)}
      </div>
    </fieldset> : <p role="status">Cadastre uma conta ou um gasto extra neste mês para vincular ao grupo.</p>}
    <p><strong>Subtotal informativo</strong> {Number.isSafeInteger(subtotal) ? money(subtotal) : "indisponível"}</p>
    {mutation.error && <p className="notice error" role="alert">{mutation.error}</p>}
    <div className="copy-selection-actions">
      {groupId && <button ref={confirmationFocus} type="button" className="secondary" disabled={locked}
        onClick={() => setConfirming(true)}>Excluir grupo</button>}
      <button type="button" className="secondary" disabled={mutation.busy} onClick={onCancel}>Cancelar</button>
      <button type="submit" className="primary" disabled={!canSave}>
        {mutation.busy ? "Salvando grupo…" : mutation.uncertain ? "Conferir tentativa anterior" : "Salvar grupo"}
      </button>
    </div>
  </form>;
}

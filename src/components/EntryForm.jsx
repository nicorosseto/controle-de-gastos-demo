import AccountIcon from "./AccountIcon.jsx";
import { accountIconGroups } from "../account-icons.js";
import { previousMonth } from "../domain/ledger.js";
import { validateInstallment } from "../domain/installments.js";
import { readDraft, saveDraft } from "../draft.js";
import DateField from "./DateField.jsx";
import { parseBrDate } from "../preview/dates.js";
import { useEffect, useRef, useState } from "react";
import { types, monthLabel } from "../preview/fixtures.js";
const monthInput = (value) =>
  value ? value.split("-").reverse().join("/") : "";
const monthValue = (value) =>
  value ? value.split("/").reverse().join("-") : "";
const defaultStatus = (type) => ["salario", "reserva"].includes(type) ? "Previsto" : type === "extra" ? "Pago" : "Pendente";
export default function EntryForm({
  period,
  onAdd,
  offline,
  real = false,
  entry,
  categories = [],
  subject,
  inlineType,
  onCancel,
  writeDisabled,
  iconChoice = "",
}) {
  const [draft] = useState(() => {
    const value = readDraft(subject);
    return (value?.baseEntry?.id || null) === (entry?.id || null) &&
      (!inlineType || (monthValue(value?.fields?.period) === period &&
        (inlineType === "reserva" ? ["salario", "reserva"].includes(value.fields.type) : value.fields.type === inlineType)))
      ? value
      : null;
  });
  const [selectedIcon, setSelectedIcon] = useState(draft?.fields?.accountIcon ?? iconChoice);
  const original = draft?.baseEntry || entry;
  const initial = draft
    ? {
        ...entry,
        ...draft.fields,
        cents: Math.round(Number(draft.fields.amount) * 100),
        period: inlineType ? period : monthValue(draft.fields.period),
        reference: monthValue(draft.fields.reference),
        due: parseBrDate(draft.fields.due),
        effective: parseBrDate(draft.fields.effective),
        include: draft.fields.include === "on",
      }
    : entry;
  const [descriptionText, setDescriptionText] = useState(initial?.description ?? "");
  const [type, setType] = useState(initial?.type || inlineType || "despesa"),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false),
    [uncertain, setUncertain] = useState(false);
  const [categoryId, setCategoryId] = useState(initial?.categoryId || "");
  const [reference, setReference] = useState(
    monthInput(initial?.reference ?? previousMonth(initial?.period || period)),
  );
  const [referenceEdited, setReferenceEdited] = useState(
    initial?.reference !== undefined && initial.reference !== previousMonth(initial?.period || period),
  );
  function updatePeriod(value) {
    if (!entry && !referenceEdited && /^(0[1-9]|1[0-2])\/[0-9]{4}$/.test(value))
      setReference(monthInput(previousMonth(monthValue(value))));
    setSelectedPeriod(value);
  }
  const [selectedPeriod, setSelectedPeriod] = useState(
    monthInput(initial?.period || period),
  );
  const pending = useRef(null);
  const description = useRef(null);
  const savedParcelled = draft?.fields?.parcelled;
  const installmentFields = savedParcelled === undefined ? entry?.installment
    : { number: draft.fields.installmentNumber, total: draft.fields.installmentTotal };
  const [parcelled, setParcelled] = useState(
    savedParcelled === undefined ? !!entry?.installment : savedParcelled === "on",
  );
  useEffect(() => {
    description.current?.focus();
  }, []);
  const income = ["salario", "reserva"].includes(type);
  const statusForType = (nextType) => initial?.type === nextType ? initial.status : defaultStatus(nextType);
  async function submit(event) {
    event.preventDefault();
    if (busy || writeDisabled) return;
    if (offline) {
      setMessage(
        "Sem conexão. Seus campos foram mantidos. Tente novamente quando estiver online.",
      );
      return;
    }
    let item = pending.current?.item;
    if (!item) {
      const data = new FormData(event.currentTarget);
      let chosenPeriod = real && !inlineType ? monthValue(data.get("period")) : period;
      const due = parseBrDate(data.get("due"));
      if (
        real &&
        entry &&
        due &&
        due !== entry.due &&
        due.slice(0, 7) !== entry.period
      ) {
        if (
          window.confirm(
            "O vencimento mudou de mês. Deseja que o mês financeiro acompanhe? OK: acompanha. Cancelar: mantém o mês informado.",
          )
        ) {
          chosenPeriod = due.slice(0, 7);
          setSelectedPeriod(monthInput(chosenPeriod));
        }
      }
      const changed =
        real &&
        (entry
          ? chosenPeriod !== entry.period ||
            (due !== entry.due && due && due.slice(0, 7) !== entry.period)
          : due && due.slice(0, 7) !== chosenPeriod);
      if (
        changed &&
        !window.confirm(
          `Manter este lançamento no mês ${monthInput(chosenPeriod)}, com vencimento ${data.get("due") || "não informado"}?`,
        )
      )
        return;
      item = {
        ...(entry ? { id: entry.id, version: original.version } : {}),
        description: data.get("description").trim(),
        cents: Math.round(Number(data.get("amount")) * 100),
        type,
        status: data.get("status"),
        categoryId: data.get("categoryId"),
        category: data.get("category"),
        period: chosenPeriod,
        due,
        reference: monthValue(data.get("reference")),
        effective: parseBrDate(data.get("effective")),
        include: data.get("include") === "on",
        notes: data.get("notes"),
        confirmPeriodChange: !!changed,
        installment: data.get("parcelled") === "on"
          ? { number: Number(data.get("installmentNumber")), total: Number(data.get("installmentTotal")) }
          : null,
      };
      try {
        validateInstallment(item.installment, entry?.installment, item);
      } catch (failure) {
        setMessage(failure.message);
        return;
      }
      pending.current = { item, key: crypto.randomUUID(), icon: data.get("accountIcon") };
    }
    setBusy(true);
    setMessage("");
    try {
      await onAdd(item, pending.current.key, pending.current.icon);
      pending.current = null;
    } catch (error) {
      setMessage(error.network ? "Sem conexão com o servidor. Seus campos foram mantidos." : error.message);
      setUncertain(error.status === 503);
      if (error.status !== 503) pending.current = null;
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      onSubmit={submit}
      aria-label={inlineType ? "Linha de lançamento" : undefined}
      className={inlineType ? "entry-form inline-entry" : "entry-form"}
      onChange={(event) => {
        if (real && !uncertain) {
          try {
            const fields = Object.fromEntries(new FormData(event.currentTarget));
            fields.parcelled ??= "";
            if (event.target.name === "type") fields.status = statusForType(fields.type);
            if (!entry && !inlineType && event.target.name === "due") {
              const due = parseBrDate(fields.due);
              if (due) fields.period = monthInput(due.slice(0, 7));
            }
            if (!entry && !referenceEdited && event.target.name !== "reference" && /^(0[1-9]|1[0-2])\/[0-9]{4}$/.test(fields.period))
              fields.reference = monthInput(previousMonth(monthValue(fields.period)));
            saveDraft(subject, { baseEntry: original || null, fields });
          } catch {
            setMessage(
              "O rascunho não pôde ser preservado nesta aba. Não recarregue antes de salvar.",
            );
          }
        }
      }}
    >
      {!inlineType && <p className="muted">
        {real
          ? "Alterações são enviadas à API e só são confirmadas após resposta do servidor."
          : "Experimente o formulário. Nada será gravado em uma planilha; os dados voltam ao início ao recarregar."}
      </p>}
      <fieldset disabled={busy || uncertain}>
        {inlineType === "reserva" && <label>
          Origem do recebimento
          <select name="type" value={type} onChange={(event) => setType(event.target.value)}>
            <option value="salario">{types.salario}</option>
            <option value="reserva">{types.reserva}</option>
          </select>
        </label>}
        {inlineType && inlineType !== "reserva" && <input name="type" type="hidden" value={type} />}
        <div className="entry-description-row">
          <label>
            Descrição
            <input
              ref={description}
              name="description"
              required
              maxLength={120}
              value={descriptionText}
              onChange={(event) => setDescriptionText(event.target.value)}
              placeholder="Ex.: conta de energia"
            />
          </label>
          <label>
            Ícone
            <span className="account-icon-field">
              <span className="account-icon-preview" aria-hidden="true">
                <AccountIcon choice={selectedIcon} item={{
                  description: descriptionText,
                  category: categories.find(({ id }) => id === categoryId)?.name ?? initial?.category,
                  type,
                }} />
              </span>
              <select aria-label="Ícone" name="accountIcon" value={selectedIcon} onChange={(event) => setSelectedIcon(event.target.value)}>
                <option value="">Automático</option>
                {Object.entries(accountIconGroups).map(([group, icons]) => (
                  <optgroup key={group} label={group}>
                    {Object.entries(icons).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </optgroup>
                ))}
              </select>
            </span>
          </label>
        </div>
        <div className="form-grid">
          <label>
            Valor (R$)
            <input
              type="number"
              inputMode="decimal"
              name="amount"
              min="0.01"
              step="0.01"
              required
              defaultValue={initial ? initial.cents / 100 : ""}
              placeholder="0,00"
            />
          </label>
          <label>
            Categoria
            {real ? (
              <select
                name="categoryId"
                aria-label="Categoria"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                required
              >
                <option value="">Selecione uma categoria</option>
                {categories
                  .filter((c) => !c.archived || c.id === entry?.categoryId)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                      {c.archived ? " (arquivada)" : ""}
                    </option>
                  ))}
              </select>
            ) : (
              <select name="category">
                <option>Dia a dia</option>
                <option>Casa</option>
                <option>Lazer</option>
                <option>Renda</option>
              </select>
            )}
          </label>
          {!inlineType && <label>
            Mês de pagamento
            {real ? (
              <input
                name="period"
                value={selectedPeriod}
                onChange={(e) => updatePeriod(e.target.value)}
                placeholder="mm/aaaa"
                pattern="(0[1-9]|1[0-2])/[0-9]{4}"
                required
              />
            ) : (
              <>
                <input type="text" value={monthLabel(period)} readOnly />
                <input type="hidden" name="period" value={period} />
              </>
            )}
            <small>
              {real
                ? "Formato mm/aaaa. Mudar o mês exige confirmação."
                : "Na prévia, o período acompanha o mês aberto."}
            </small>
          </label>}
          {inlineType && <input name="period" type="hidden" value={monthInput(period)} />}
          <label>
            Referência de consumo
            <input
              type="text"
              name="reference"
              value={reference}
              onChange={(e) => { setReferenceEdited(true); setReference(e.target.value); }}
              inputMode="numeric"
              placeholder="mm/aaaa"
              pattern="(0[1-9]|1[0-2])/[0-9]{4}"
              title="Informe mês e ano em mm/aaaa"
            />
            <small>Você pode alterar o mês sugerido ou deixar em branco.</small>
          </label>
          {!income && (
            <DateField
              name="due"
              label="Vencimento"
              initial={initial?.due}
              onDateChange={(value) => {
                if (real && !entry && !inlineType && value)
                  updatePeriod(monthInput(value.slice(0, 7)));
              }}
            />
          )}
          <label>
            Situação
            <select
              name="status"
              aria-label="Situação"
              aria-describedby={type === "extra" ? "extra-status-help" : undefined}
              key={type}
              defaultValue={statusForType(type)}
            >
              {(income ? ["Previsto", "Recebido"] : ["Pendente", "Pago"]).map(
                (s) => (
                  <option key={s}>{s}</option>
                ),
              )}
            </select>
            {type === "extra" && <small id="extra-status-help">Um novo gasto extra começa como Pago, pois já foi realizado. Você pode ajustar a situação.</small>}
          </label>
          {!inlineType && (
          <DateField
            name="effective"
            label="Data efetiva (opcional)"
            initial={initial?.effective}
          />)}
        </div>
        {!income && (
          <>
            <label className="checkbox">
              <input type="checkbox" name="parcelled" checked={parcelled} onChange={(e) => setParcelled(e.target.checked)} />
              Parcelado
            </label>
            {parcelled && (
              <div className="form-grid">
                <label>
                  Total de parcelas
                  <input type="number" inputMode="numeric" name="installmentTotal" min="1" step="1" required defaultValue={installmentFields?.total} />
                </label>
                <label>
                  Parcela deste mês
                  <input type="number" inputMode="numeric" name="installmentNumber" min="1" step="1" required defaultValue={installmentFields?.number ?? 1} />
                </label>
              </div>
            )}
          </>
        )}
        {inlineType ? <input type="hidden" name="include" value="on" /> : <label className="checkbox">
          <input
            type="checkbox"
            name="include"
            defaultChecked={initial?.include ?? true}
          />
          Incluir no saldo do mês
        </label>}
        <label>
          Observação
          <textarea
            name="notes"
            rows={3}
            defaultValue={initial?.notes}
            placeholder="Informações adicionais (opcional)"
          />
        </label>
        {!inlineType && <details className="entry-move">
          <summary>Mudar quadro ou origem do recebimento</summary>
          <label>
            Quadro ou origem
            <select name="type" value={type} onChange={(event) => setType(event.target.value)}>
              <option value="despesa">Contas do mês</option>
              <option value="extra">Gastos extras</option>
              <option value="salario">{types.salario}</option>
              <option value="reserva">{types.reserva}</option>
            </select>
          </label>
        </details>}
      </fieldset>
      {message && (
        <p role="alert" className="notice error">
          {message}
          {uncertain && " Use o botão abaixo para conferir a mesma tentativa."}
        </p>
      )}
      {!real && !inlineType && (
        <p className="muted small">
          Demonstração temporária, sem persistência entre dispositivos.
        </p>
      )}
      {writeDisabled && <p className="notice warning">A gravação está desligada neste ambiente.</p>}
      <div className={inlineType ? "inline-entry-actions" : undefined}>
      <button className="primary" type="submit" disabled={busy || writeDisabled}>
        {busy
          ? "Aguardando confirmação…"
          : uncertain
            ? "Conferir tentativa anterior"
            : real
              ? entry
                ? "Salvar alterações"
                : "Salvar lançamento"
              : "Adicionar à demonstração"}
      </button>
      {onCancel && <button className="secondary" type="button" onClick={onCancel} data-cancel-entry disabled={busy || uncertain}>Cancelar</button>}
      </div>
    </form>
  );
}

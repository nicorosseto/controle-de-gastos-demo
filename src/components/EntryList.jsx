import OrderedRows from "./OrderedRows.jsx";
import { orderableEntry, rowOrders, rowStatusClass, savedOrder } from "../row-order.js";
import TransferGroup from "./TransferGroup.jsx";
import { isTransferExpense } from "../domain/ledger.js";
import { groupDefaultName } from "../preview/fixtures.js";
import { useLayoutEffect, useRef, useState } from "react";
import { readAccountIcon } from "../account-icons.js";
import AccountIcon from "./AccountIcon.jsx";
import MonthBoardGrid from "./MonthBoardGrid.jsx";
import { createBoardGrid, readBoardGrid, useDesktopBoardGrid, writeBoardGrid } from "../month-board-grid.js";
import EntryComposer from "./EntryComposer.jsx";
import { ArrowDownLeft, ArrowUpRight, ArrowUp, ArrowDown, ChevronDown, CircleCheck, Clock, Plus } from "lucide-react";
import { isOneOff } from "../domain/month-copy.js";
import { money, types } from "../preview/fixtures.js";
const initialOrder = ["reserva", "despesa", "extra"];
const genericCategories = {
  despesa: ["despesa", "despesas", "contas do mês"],
  extra: ["gasto extra", "gastos extras"],
  salario: ["salário", "salários"],
  reserva: ["ganho da reserva", "ganhos da reserva"],
};

function entryClassification(item, panel) {
  const category = item.category?.trim();
  const distinct = category && !genericCategories[item.type]?.includes(category.toLowerCase());
  const typeLabel = isOneOff(item) ? "Entrada pontual" : types[item.type];
  return [distinct && category, (!panel || isOneOff(item)) && typeLabel].filter(Boolean).join(" · ");
}

function readStacked(subject) {
  try {
    return !!subject && localStorage.getItem(`controle-gastos:quadros:${subject}`) === "empilhados";
  } catch {
    return false;
  }
}
export default function EntryList({
  items, onEdit, onToggle, onDelete, changingEntries, writeDisabled, panel = false, transferGroups = [], onManageTransfer, period, inlineType, onStart, inlineForm, subject, iconChoices,
}) {
  const storageKey = `controle-gastos:linhas:${subject || "previa"}:${period || "lista"}`;
  const [rowOrder, setRowOrder] = useState(() => {
    const mode = savedOrder(storageKey).mode;
    return Object.hasOwn(rowOrders, mode) ? mode : "original";
  });
  function changeRowOrder(mode) {
    setRowOrder(mode);
    try { localStorage.setItem(storageKey, JSON.stringify({ ...savedOrder(storageKey), mode })); }
    catch { /* The selection still applies in this view. */ }
  }
  const [order, setOrder] = useState(initialOrder);
  const [reordering, setReordering] = useState(false);
  const [gridLayout, setGridLayout] = useState(() => panel ? readBoardGrid(subject) : null);
  const desktopGrid = useDesktopBoardGrid();
  const customGrid = panel && desktopGrid && !!gridLayout;
  const [stacked, setStacked] = useState(() => readStacked(subject));
  const [expanded, setExpanded] = useState(() => inlineType ? { [inlineType]: true } : {});
  const movable = customGrid ? [...gridLayout].sort((a, b) => a.y - b.y || a.x - b.x).map(({ i }) => i)
    : stacked ? order.filter((type) => type !== "extra") : order;
  const [announcement, setAnnouncement] = useState("");
  const previousComposer = useRef(null);
  useLayoutEffect(() => {
    if (!inlineType && previousComposer.current) {
      document.getElementById(`add-entry-${previousComposer.current}`)?.focus();
    }
    previousComposer.current = inlineType;
  }, [inlineType]);
  function saveGrid(next) {
    setGridLayout(next);
    writeBoardGrid(subject, next);
  }
  function move(type, offset, title) {
    const next = movable.indexOf(type) + offset;
    if (customGrid) {
      const destination = movable[next];
      saveGrid(gridLayout.map((item) => item.i === type ? { ...item, i: destination }
        : item.i === destination ? { ...item, i: type } : item));
    } else {
      const updated = [...order];
      const from = order.indexOf(type);
      const to = order.indexOf(movable[next]);
      [updated[from], updated[to]] = [updated[to], updated[from]];
      setOrder(updated);
    }
    setAnnouncement(`${title}, posição ${next + 1} de ${movable.length}.`);
    const direction = next + offset < 0 || next + offset >= movable.length ? -offset : offset;
    requestAnimationFrame(() => document.getElementById(`move-${type}-${direction}`)?.focus());
  }
  const income = items
    .filter((item) => ["salario", "reserva"].includes(item.type))
    .sort(
      (a, b) => Number(b.type === "salario") - Number(a.type === "salario"),
    );
  const expenses = items.filter(
    (item) => !["salario", "reserva"].includes(item.type),
  );
  const receipts = [income, "Recebimentos", "income", "Recebidos + previstos"];
  const groups = panel
    ? [
        [...receipts, false, "reserva", "Adicionar recebimento"],
        [expenses.filter((item) => item.type === "despesa"), "Contas do mês", "expenses", "Pagas + pendentes", true, "despesa", "Adicionar conta"],
        [expenses.filter((item) => item.type === "extra"), "Gastos extras", "expenses", "Pagos + pendentes", false, "extra", "Adicionar gasto extra"],
      ].sort((a, b) => order.indexOf(a[5]) - order.indexOf(b[5]))
    : [
        receipts,
        [expenses, "Gastos", "expenses", "Despesas regulares e gastos extras"],
      ];
  function renderGroup([rows, title, kind, subtitle, showTransfers, addType, addLabel]) {
    const total = money(rows.filter((item) => item.include).reduce((sum, item) => sum + item.cents, 0));
    const orderable = rows.map(orderableEntry);
    if (showTransfers) {
      for (const group of transferGroups) {
        const members = items.filter((entry) => isTransferExpense(entry) && group.entryIds.includes(entry.id)).map(orderableEntry);
        if (!members.length && !onManageTransfer) continue;
        orderable.push({
          id: `group:${group.id}`, group, rows: members, name: group.name || groupDefaultName,
          cents: members.reduce((sum, row) => sum + row.cents, 0),
          due: members.map((row) => row.due).filter(Boolean).sort()[0],
          pending: members.some((row) => row.pending),
        });
      }
    }
    const open = !!expanded[addType] || inlineType === addType;
    return (
      (panel || rows.length > 0) && (
        <section
          key={title}
          className={`entry-group ${kind}`}
          aria-label={title}
        >
          <div className={panel ? "group-heading board-desktop-heading" : "group-heading"}>
            <div>
              <h3>
                {!panel && (kind === "income" ? (
                  <ArrowDownLeft size={17} />
                ) : (
                  <ArrowUpRight size={17} />
                ))}{" "}
                {title}
              </h3>
              {!panel && <p>{subtitle}</p>}
            </div>
            <strong>{total}</strong>
          </div>
          {panel && <h3 className="board-mobile-heading">
            <button type="button" className="group-heading"
              aria-expanded={open} aria-controls={`board-content-${addType}`}
              onClick={() => setExpanded((current) => ({ ...current, [addType]: !open }))}>
              <span>{title}</span><strong>{total}</strong><ChevronDown size={18} aria-hidden="true" />
            </button>
          </h3>}
          {panel && reordering && movable.includes(addType) && <div className="board-moves">
            {[-1, 1].map((offset) => {
              const position = movable.indexOf(addType) + offset;
              const Arrow = offset < 0 ? ArrowUp : ArrowDown;
              return <button key={offset} id={`move-${addType}-${offset}`} type="button"
                className="secondary" disabled={!!inlineType || position < 0 || position >= movable.length}
                aria-label={`Mover ${title} para ${offset < 0 ? "antes" : "depois"}`}
                onClick={() => move(addType, offset, title)}>
                <Arrow size={18} aria-hidden="true" />
              </button>;
            })}
          </div>}
          {!panel && <div className="table-head" aria-hidden="true">
            <span>Descrição / categoria</span>
            <span>Vencimento</span>
            <span>Situação</span>
            <span>Valor</span>
          </div>}
          <div className={panel ? `board-content${open ? " expanded" : ""}` : undefined}
            id={panel ? `board-content-${addType}` : undefined}>
            {!rows.length && <p className="panel-group-empty">Nenhum registro neste grupo.</p>}
            <OrderedRows rows={orderable} mode={panel ? rowOrder : "original"} className="entry-list"
              scope={addType} storageKey={storageKey} renderRow={(row, controls) => {
                if (row.group) return <li key={row.id} data-ordered-row className="transfer-list-item">
                  <TransferGroup {...row} onManage={onManageTransfer} disabled={writeDisabled || !!inlineType}
                    mode={rowOrder} storageKey={storageKey} />
                  {controls}
                </li>;
                const item = row.entry;
                const settled = ["Pago", "Recebido"].includes(item.status);
                const StatusIcon = settled ? CircleCheck : Clock;
                const incomeRow = ["salario", "reserva"].includes(item.type);
                const nextStatus = incomeRow ? (settled ? "Previsto" : "Recebido") : (settled ? "Pendente" : "Pago");
                const changing = !!changingEntries?.has(item.id);
                const statusClass = `status ${settled ? "done" : "pending"}`;
                const statusText = <>
                  <StatusIcon size={15} aria-hidden="true" />
                  {item.status}
                  {item.overdue ? " · Atrasado" : ""}
                </>;
                const status = onToggle ? (
                  <button type="button" className={`${statusClass} status-button`}
                    aria-label={`${item.status}${item.overdue ? " · Atrasado" : ""}: mudar para ${nextStatus} em ${item.description}`}
                    aria-disabled={changing || writeDisabled || undefined}
                    aria-busy={changing || undefined}
                    onClick={() => onToggle(item)}>
                    {statusText}
                  </button>
                ) : <span className={statusClass}>{statusText}</span>;
                const due = item.due?.split("-").reverse().join("/");
                const classification = entryClassification(item, panel);
                return (
                  <li
                    key={row.id}
                    data-ordered-row
                    className={`${rowStatusClass(item)}${item.type === "salario" ? " salary-entry" : ""}`}
                  >
                    <div className="entry-name">
                      <AccountIcon item={item} choice={iconChoices?.[item.id] ?? readAccountIcon(subject, item.id)} />
                      <div>
                        {item.type === "salario" && (
                          <span className="salary-label">SALÁRIO DO MÊS</span>
                        )}
                        <strong>{item.description}</strong>
                        {panel && status}
                        {classification && <small>{classification}</small>}
                        {panel && due && <small>Vencimento: {due}</small>}
                        {item.installment && <small>Parcela {item.installment.number}/{item.installment.total}</small>}
                        {panel && !item.include && <small>Informativo · fora do saldo</small>}
                        {panel && item.notes && <small className="entry-note">Observação: {item.notes}</small>}
                      </div>
                    </div>
                    {!panel && <><span className="due">{due || "Sem vencimento"}</span>{status}</>}
                    <strong className="entry-value">
                      <span className="sr-only">
                        {kind === "income" ? "Entrada: " : "Saída: "}
                      </span>
                      {kind === "income" ? "+" : "−"} {money(item.cents)}
                    </strong>
                    {controls}
                    {onEdit && (
                      <div className="entry-actions">
                        <button
                          className="text-button"
                          disabled={!!inlineType || changing}
                          id={`edit-entry-${item.id}`}
                          onClick={() => onEdit(item)}
                        >
                          Editar
                        </button>
                        <button
                          className="text-button"
                          disabled={changing || writeDisabled}
                          onClick={() => onDelete(item)}
                        >
                          Excluir
                        </button>
                      </div>
                    )}
                  </li>
                );
              }} />
            {showTransfers && onManageTransfer && <div className="panel-transfer-actions">
              <button type="button" className="secondary" disabled={writeDisabled || !!inlineType} id="open-transfer-new"
                onClick={(event) => onManageTransfer(undefined, event)}>Novo grupo de transferência</button>
            </div>}
            {addType && (
              <div className="entry-group-add">
                <button
                    id={`add-entry-${addType}`}
                    type="button"
                    className="secondary add-entry-button"
                    aria-label={addLabel}
                    disabled={!!inlineType}
                    onClick={() => onStart(addType)}
                  >
                    <Plus size={18} aria-hidden="true" />
                </button>
                {inlineType === addType && <EntryComposer originId={`add-entry-${addType}`} title={addLabel}>
                  {inlineForm}
                </EntryComposer>}
              </div>
            )}
          </div>
        </section>
      )
    );
  }

  return (
    <>
      {panel && <div className="board-toolbar">
        <h2 id="panel-movements">Movimentações do mês</h2>
        <label className="row-order">Ordem das linhas
          <select value={rowOrder} onChange={(event) => changeRowOrder(event.target.value)}>
            {Object.entries(rowOrders).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <button type="button" className="secondary" disabled={!!inlineType} aria-pressed={reordering}
          onClick={() => setReordering(!reordering)}>
          {reordering ? "Concluir reorganização" : "Reorganizar quadros"}
        </button>
        {reordering && <p>{customGrid
          ? "Arraste pelo cabeçalho ou use as setas para trocar posições. Puxe o canto inferior direito para redimensionar."
          : "Use as setas para mudar a ordem dos quadros."}</p>}
        {reordering && desktopGrid && <button type="button" className="secondary"
          disabled={!!inlineType} onClick={() => saveGrid(customGrid ? null : createBoardGrid(order, groups, stacked))}>
          {customGrid ? "Restaurar layout anterior" : "Personalizar grade"}
        </button>}
        {reordering && !customGrid && <button type="button" className="secondary board-stack-action"
          aria-pressed={stacked} disabled={!!inlineType}
          onClick={() => {
            setStacked(!stacked);
            if (subject) {
              try {
                if (stacked) localStorage.removeItem(`controle-gastos:quadros:${subject}`);
                else localStorage.setItem(`controle-gastos:quadros:${subject}`, "empilhados");
              } catch {
                // The layout remains available for the current month.
              }
            }
            setAnnouncement(stacked ? "Gastos extras em uma coluna própria." : "Gastos extras abaixo de Recebimentos.");
          }}>
          {stacked ? "Separar Gastos extras" : "Colocar Gastos extras abaixo de Recebimentos"}
        </button>}
        <span className="sr-only" role="status">{announcement}</span>
      </div>}
      {customGrid ? <MonthBoardGrid layout={gridLayout} editable={reordering && !inlineType}
        onSave={saveGrid} renderBoard={(id) => renderGroup(groups.find((group) => group[5] === id))} />
      : <div className={panel ? `entry-groups panel-groups${stacked ? " stacked" : ""}` : "entry-groups"}>
        {stacked ? groups.filter((group) => group[5] !== "extra").map((group) =>
          group[5] === "reserva" ? (
            <div className="board-stack" key="recebimentos-gastos-extras">
              {renderGroup(group)}
              {renderGroup(groups.find((candidate) => candidate[5] === "extra"))}
            </div>
          ) : renderGroup(group)
        ) : groups.map(renderGroup)}
      </div>}
    </>
  );
}

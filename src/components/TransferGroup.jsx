import OrderedRows from "./OrderedRows.jsx";
import { rowStatusClass } from "../row-order.js";
import { money } from "../preview/fixtures.js";

export default function TransferGroup({ group, rows, name, cents, onManage, disabled, mode, storageKey }) {
  return (
    <details className="panel-transfer">
      <summary><span>{name}</span><strong>{Number.isSafeInteger(cents) ? money(cents) : "Subtotal indisponível"}</strong></summary>
      <p>Subtotal informativo. As despesas já estão nos totais do mês de acordo com a configuração de cada lançamento.</p>
      {rows.length === 0 && <p>Nenhuma despesa vinculada.</p>}
      <OrderedRows rows={rows} mode={mode} scope={`transfer:${group.id}`} storageKey={storageKey}
        className="transfer-rows" renderRow={({ entry }, controls) => (
          <li key={entry.id} data-ordered-row className={rowStatusClass(entry)}>
            <span>{entry.description}<small>{entry.status}{!entry.include && " · fora do saldo"}</small></span>
            <strong>{money(entry.cents)}</strong>
            {controls}
          </li>
        )} />
      {onManage && <button type="button" className="secondary" disabled={disabled} id={`open-transfer-${group.id}`} onClick={(event) => onManage(group.id, event)}>
        Editar grupo
      </button>}
    </details>
  );
}

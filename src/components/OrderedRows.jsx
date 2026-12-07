import { useEffect, useEffectEvent, useRef, useState } from "react";
import Sortable from "sortablejs";
import { savedOrder } from "../row-order.js";
import { ArrowDown, ArrowUp, GripVertical } from "lucide-react";

export default function OrderedRows({ rows, mode, scope, storageKey, className, renderRow }) {
  const [saved, setSaved] = useState(() => savedOrder(storageKey)[scope] || []);
  const [announcement, announce] = useState("");
  const listRef = useRef(null);
  const positions = new Map(saved.map((id, index) => [id, index]));
  const comparisons = {
    pending: (a, b) => Number(b.pending) - Number(a.pending),
    high: (a, b) => b.cents - a.cents,
    low: (a, b) => a.cents - b.cents,
    due: (a, b) => (a.due || "9999").localeCompare(b.due || "9999"),
    name: (a, b) => a.name.localeCompare(b.name, "pt-BR"),
    manual: (a, b) => (positions.get(a.id) ?? Infinity) - (positions.get(b.id) ?? Infinity),
  };
  const ordered = mode === "original" ? rows : [...rows].sort(comparisons[mode]);
  function move(from, to, focus) {
    if (from === to) return;
    const ids = ordered.map(({ id }) => id);
    const [id] = ids.splice(from, 1);
    ids.splice(to, 0, id);
    setSaved(ids);
    try {
      localStorage.setItem(storageKey, JSON.stringify({ ...savedOrder(storageKey), [scope]: ids }));
    } catch { /* The order still works in this view. */ }
    announce(`${ordered[from].name}, posição ${to + 1} de ${ids.length}.`);
    if (focus) requestAnimationFrame(() => {
      const controls = focus.closest(".row-move-controls");
      (focus.disabled ? controls?.querySelector("button:not(:disabled)") : focus)?.focus();
    });
  }
  const onSort = useEffectEvent(move);
  const manual = mode === "manual" && ordered.length > 1;
  useEffect(() => {
    if (!manual) return;
    const list = listRef.current;
    const sortable = Sortable.create(list, {
      handle: ".row-grip",
      filter: (event) => event.target.closest("ul") !== list,
      preventOnFilter: false,
      draggable: "> [data-ordered-row]",
      direction: "vertical",
      animation: matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 150,
      ghostClass: "row-placeholder",
      dragClass: "row-dragging",
      fallbackOnBody: true,
      onEnd({ item, oldIndex, newIndex }) {
        if (oldIndex == null || newIndex == null || oldIndex === newIndex) return;
        // Restore React's DOM order before committing the user's new order.
        item.remove();
        list.insertBefore(item, list.children[oldIndex] || null);
        onSort(oldIndex, newIndex);
      },
    });
    return () => sortable.destroy();
  }, [manual]);
  return <>
    <ul ref={listRef} className={className}>
      {ordered.map((row, index) => renderRow(row, manual && (
        <div className="row-move-controls">
          <span className="row-grip" aria-hidden="true" title={`Arrastar ${row.name}`}><GripVertical size={19} /></span>
          <button type="button" disabled={index === 0} aria-label={`Subir ${row.name}`}
            onClick={(event) => move(index, index - 1, event.currentTarget)}><ArrowUp size={16} aria-hidden="true" /></button>
          <button type="button" disabled={index === ordered.length - 1} aria-label={`Descer ${row.name}`}
            onClick={(event) => move(index, index + 1, event.currentTarget)}><ArrowDown size={16} aria-hidden="true" /></button>
        </div>
      )))}
    </ul>
    <span className="sr-only" role="status">{announcement}</span>
  </>;
}

import { useSyncExternalStore } from "react";

const desktop = "(min-width: 1001px)";
const boardIds = ["reserva", "despesa", "extra"];
const defaultWidth = 4;
const storageKey = (subject) => `controle-gastos:grade:${JSON.stringify(subject ?? null)}`;

function subscribe(listener) {
  const query = window.matchMedia(desktop);
  query.addEventListener("change", listener);
  return () => query.removeEventListener("change", listener);
}
function isDesktop() {
  return window.matchMedia(desktop).matches;
}
export function useDesktopBoardGrid() {
  return useSyncExternalStore(subscribe, isDesktop, () => false);
}

export function readBoardGrid(subject) {
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey(subject)));
    if (!Array.isArray(stored) || stored.length !== boardIds.length ||
      !boardIds.every((id) => stored.some((item) => item?.i === id))) return null;
    if (!stored.every(({ x, y, w, h }) => [x, y, w, h].every(Number.isInteger) &&
      x >= 0 && y >= 0 && w >= 3 && x + w <= 12 && h >= 4 && h <= 24 && y + h <= 90)) return null;
    return stored;
  } catch {
    return null;
  }
}
export function writeBoardGrid(subject, layout) {
  try {
    if (layout) localStorage.setItem(storageKey(subject), JSON.stringify(layout));
    else localStorage.removeItem(storageKey(subject));
  } catch {
    // The current layout stays available when browser storage is disabled.
  }
}

export function createBoardGrid(order, groups, stacked) {
  const accountFirst = order.indexOf("despesa") < order.indexOf("reserva");
  const shortX = accountFirst ? 7 : 0;
  const accountsX = accountFirst ? 0 : 5;
  const heights = Object.fromEntries(groups.map(([rows, , , , , id]) => [id, Math.min(15, Math.max(5, 3 + 2 * rows.length))]));
  return order.map((id, index) => {
    const h = heights[id];
    if (!stacked) return { i: id, x: index * defaultWidth, y: 0, w: defaultWidth, h };
    if (id === "despesa") return { i: id, x: accountsX, y: 0, w: 7, h };
    return { i: id, x: shortX, y: id === "extra" ? heights.reserva : 0, w: 5, h };
  });
}

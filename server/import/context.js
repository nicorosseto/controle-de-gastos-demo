import { createHash } from "../../src/portfolio/crypto.js";

export function canonicalJson(value) {
  const ordered = (item) => Array.isArray(item) ? item.map(ordered)
    : item && typeof item === "object" ? Object.fromEntries(Object.keys(item).sort().map((key) => [key, ordered(item[key])])) : item;
  return JSON.stringify(ordered(value));
}
export const digest = (value) => createHash("sha256").update(canonicalJson(value)).digest("hex");

// Only opaque version metadata leaves the server. Bind the complete state,
// including categories/tombstones, not just active entry counts or versions.
export function importContext(state) {
  const counts = new Map(state.periods.map(({ id }) => [id, 0]));
  for (const entry of state.entries) if (!entry.deleted) counts.set(entry.period, (counts.get(entry.period) || 0) + 1);
  const ordered = Object.fromEntries(Object.entries(state).map(([key, value]) => [key,
    Array.isArray(value) ? [...value].sort((a, b) => String(a.id).localeCompare(String(b.id))) : value]));
  return { importAvailable: false, snapshot: digest(ordered),
    periods: [...counts].sort().map(([period, entries]) => ({ period, entries })) };
}

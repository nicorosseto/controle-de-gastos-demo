// Sheets documents at most 180 seconds of server-side processing per request.
// Bound preparation too: a stale writer must fail before sending its batch.
export const SHEETS_PROCESSING_MS = 180000;
export const PREPARE_MS = 90000;
export const QUARANTINE_MS = 300000;
export const sameOperation = (a, b) => a.id === b.id && a.hash === b.hash;
export const retryReady = (pending, operation, now) =>
  pending.phase === "prepared" && sameOperation(pending, operation) && Number.isFinite(Date.parse(pending.startedAt)) &&
  now - Date.parse(pending.startedAt) >= QUARANTINE_MS;

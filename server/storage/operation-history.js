export const RECENT_RESULTS = 100;
// Retain every id/hash as a compact receipt: an old retry must never create again.
// Month-copy results already are compact and retain the permanent source index.
export function compactOperations(operations) {
  for (const operation of operations) {
    if (operation.result?.kind === "month-copy")
      operation.result.copies = operation.result.copies.map((copy) => ({ sourceId: copy.sourceId, id: copy.id || copy.entry.id }));
  }
  for (const operation of operations.slice(0, -RECENT_RESULTS)) {
    if (["month-copy", "receipt"].includes(operation.result?.kind)) continue;
    operation.result = { kind: "receipt", id: operation.result.id, version: operation.result.version };
  }
}

const key = (subject) => `cg_draft_${subject}`;
export function readDraft(subject) {
  try {
    return subject ? JSON.parse(sessionStorage.getItem(key(subject))) : null;
  } catch {
    return null;
  }
}
export function saveDraft(subject, draft) {
  if (subject) sessionStorage.setItem(key(subject), JSON.stringify(draft));
}
export function clearDraft(subject) {
  if (subject) sessionStorage.removeItem(key(subject));
}

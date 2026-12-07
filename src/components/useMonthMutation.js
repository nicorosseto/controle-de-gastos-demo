import { useRef, useState } from "react";
import { apiRequest } from "../api.js";

export function useMonthMutation({ path, backend, onExpired, onSuccess }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [uncertain, setUncertain] = useState(false);
  const [stale, setStale] = useState(false);
  const pending = useRef(null);
  const sending = useRef(false);

  async function submit(body, method = "POST") {
    if (sending.current) return;
    pending.current ||= { key: crypto.randomUUID(), body, method };
    sending.current = true;
    setBusy(true);
    setError("");
    try {
      const result = await apiRequest(path, { ...pending.current, csrf: backend.csrf });
      pending.current = null;
      onSuccess(result);
    } catch (failure) {
      const unknown = failure.status === 503;
      setError(failure.message + (unknown ? " Confira a mesma tentativa antes de alterar a seleção." : ""));
      setUncertain(unknown);
      setStale(failure.status === 409);
      if (!unknown) pending.current = null;
      if (failure.status === 401) onExpired?.();
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  return { submit, busy, error, uncertain, stale };
}

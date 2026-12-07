import { localApi } from "./portfolio/api.js";
const pendingKeys = new Map();
export async function apiRequest(path, { method = "GET", body, key, csrf, signal } = {}) {
  const mutation = method !== "GET" && /^\/api\/(entries|categories|month-copy|repasses)/.test(path);
  const fingerprint = method + path + JSON.stringify(body || {});
  if (mutation) {
    key = pendingKeys.get(fingerprint) || key || crypto.randomUUID();
    pendingKeys.set(fingerprint, key);
  }
  try {
    const data = await localApi(path, { method, body, key, csrf, signal });
    pendingKeys.delete(fingerprint);
    return data;
  } catch (error) {
    if ([400, 401, 403, 404, 409].includes(error.status)) pendingKeys.delete(fingerprint);
    throw error;
  }
}

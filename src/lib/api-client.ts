import { translateError } from "./error-messages.ts";

export const API_TOKEN_HEADER = "x-mcp-hub-token";
export const UNAUTHORIZED_EVENT = "playground:unauthorized";
const STORAGE_KEY = "mcp-hub-api-token";

/** The link printed in the terminal carries the token in its fragment, which is never sent. */
function readToken() {
  const hash = new URLSearchParams(window.location.hash.slice(1));
  const fromLink = hash.get("token");

  if (fromLink) {
    window.sessionStorage.setItem(STORAGE_KEY, fromLink);
    window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
    return fromLink;
  }

  return window.sessionStorage.getItem(STORAGE_KEY);
}

export async function apiFetch(path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  const token = readToken();
  if (token) headers.set(API_TOKEN_HEADER, token);
  const response = await fetch(path, { ...init, headers });
  if (response.status === 401) window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
  return response;
}

/** A POST to the local API that throws with the server's own message. */
export async function apiPost<Data>(path: string, body: unknown): Promise<Data> {
  const response = await apiFetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await response.json().catch(() => ({}))) as Data & { error?: string };
  if (!response.ok) throw new Error(translateError(data.error ?? `HTTP ${response.status}`, globalThis.document?.documentElement.lang ?? "en"));
  return data;
}

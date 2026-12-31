export const API_TOKEN_HEADER = "x-mcp-hub-token";
const STORAGE_KEY = "mcp-hub-api-token";

/** The CLI puts the token in the link fragment, which the browser never sends to a server. */
function readToken() {
  const hash = new URLSearchParams(window.location.hash.slice(1));
  const fromLink = hash.get("token");

  if (fromLink) {
    window.sessionStorage.setItem(STORAGE_KEY, fromLink);
    window.history.replaceState(
      window.history.state,
      "",
      window.location.pathname + window.location.search,
    );
    return fromLink;
  }

  return window.sessionStorage.getItem(STORAGE_KEY);
}

export function apiFetch(path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  const token = readToken();
  if (token) headers.set(API_TOKEN_HEADER, token);
  return fetch(path, { ...init, headers });
}

export function clearSessionStorage() {
  const token = readToken();
  window.sessionStorage.clear();
  if (token) window.sessionStorage.setItem(STORAGE_KEY, token);
}

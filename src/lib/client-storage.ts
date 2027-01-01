"use client";

/** Earlier versions kept keys, headers and tokens in the browser. They are removed on sight. */
const OLD_SECRET_KEYS = [
  "mcp-hub-llm-config",
  "mcp-hub-session-llm-config",
  "mcp-hub-session-models",
  "mcp-hub-session-mcp-servers",
  "ai-chat-mcp-servers",
  "mcp-hub-tool-policies",
  "mcp-hub-dictation-ok",
];

export function forgetOldSecrets() {
  try {
    for (const storage of [window.localStorage, window.sessionStorage]) {
      for (const key of OLD_SECRET_KEYS) storage.removeItem(key);
      for (const key of Object.keys(storage)) if (key.startsWith("mcp-hub-oauth-pending")) storage.removeItem(key);
    }
    document.cookie = "mcp-hub-configured=; max-age=0; path=/";
  } catch {
    // Storage blocked: there is nothing to remove.
  }
}

/** Only choices, such as which model or servers are selected. */
export function readSessionJson<T>(key: string): T | null {
  try {
    return JSON.parse(window.sessionStorage.getItem(key) ?? "null") as T | null;
  } catch {
    return null;
  }
}

export function writeSessionJson(key: string, value: unknown) {
  try {
    window.sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage failures.
  }
}

import test from "node:test";
import assert from "node:assert/strict";
import { apiFetch, clearSessionStorage } from "../src/lib/api-client.ts";

function fakeBrowser(t, url) {
  const store = new Map();
  const calls = [];
  const location = new URL(url);
  globalThis.window = {
    location,
    history: { state: null, replaceState: (_state, _title, next) => (location.href = new URL(next, location).href) },
    sessionStorage: {
      getItem: (key) => store.get(key) ?? null,
      setItem: (key, value) => store.set(key, value),
    },
  };
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (path, init) => {
    calls.push({ path, headers: new Headers(init?.headers) });
    return new Response("{}");
  };
  t.after(() => {
    delete globalThis.window;
    globalThis.fetch = realFetch;
  });
  return { calls, location, store };
}

test("takes the token from the link, sends it and removes it from the address bar", async (t) => {
  const browser = fakeBrowser(t, "http://127.0.0.1:3000/chat#token=abc123");
  await apiFetch("/api/chat", { method: "POST", headers: { "Content-Type": "application/json" } });
  assert.equal(browser.calls[0].headers.get("x-mcp-hub-token"), "abc123");
  assert.equal(browser.calls[0].headers.get("content-type"), "application/json");
  assert.equal(browser.location.href, "http://127.0.0.1:3000/chat");

  await apiFetch("/api/chat");
  assert.equal(browser.calls[1].headers.get("x-mcp-hub-token"), "abc123");
});

test("sends no token header when the app was opened without one", async (t) => {
  const browser = fakeBrowser(t, "http://127.0.0.1:3000/chat");
  await apiFetch("/api/chat");
  assert.equal(browser.calls[0].headers.has("x-mcp-hub-token"), false);
});

test("reset clears storage but keeps the session token", async (t) => {
  const browser = fakeBrowser(t, "http://127.0.0.1:3000/chat#token=abc123");
  browser.store.set("other", "1");
  globalThis.window.sessionStorage.clear = () => browser.store.clear();
  clearSessionStorage();
  assert.equal(browser.store.has("other"), false);
  await apiFetch("/api/chat");
  assert.equal(browser.calls[0].headers.get("x-mcp-hub-token"), "abc123");
});

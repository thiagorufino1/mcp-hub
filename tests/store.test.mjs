import test from "node:test";
import assert from "node:assert/strict";
import { MASK } from "../src/lib/secrets.ts";
import * as store from "../src/lib/store.ts";

const azure = { provider: "azure", endpoint: "https://a.example", apiKey: "sk-real-1", deployment: "d1", apiVersion: "v" };
const server = (extra = {}) => ({
  id: "s1", name: "Docs", enabled: true, transport: "streamable-http", url: "https://mcp.example/mcp",
  args: [], env: {}, headers: { Authorization: "Bearer real-token" }, tools: [], connectionStatus: "pending", ...extra,
});
const tool = { name: "echo", description: "Echo", inputSchema: { type: "object" } };

test.beforeEach(() => store.resetStore());

test("a saved model key is used by the server and never listed", () => {
  const id = store.saveModel({ name: "one", config: azure });
  assert.equal(store.getModel(id).config.apiKey, "sk-real-1");
  assert.ok(!JSON.stringify(store.listModels()).includes("sk-real-1"));
  assert.equal(store.listModels()[0].config.apiKey, MASK);
});

test("editing with the mask or an empty key keeps the key", () => {
  const id = store.saveModel({ name: "one", config: azure });
  for (const apiKey of [MASK, ""]) {
    store.saveModel({ id, name: "renamed", config: { ...azure, apiKey, deployment: "d2" } });
    assert.equal(store.getModel(id).config.apiKey, "sk-real-1");
  }
});

test("a stored key is not sent to a new endpoint", () => {
  const id = store.saveModel({ name: "one", config: azure });
  assert.throws(
    () => store.resolveModelConfig({ ...azure, endpoint: "https://attacker.example", apiKey: MASK }, id),
    /enter the key again/i,
  );
});

test("two models of the same provider keep their own keys", () => {
  const a = store.saveModel({ name: "one", config: azure });
  const b = store.saveModel({ name: "one", config: { ...azure, apiKey: "sk-real-2" } });
  assert.equal(store.getModel(a).config.apiKey, "sk-real-1");
  assert.equal(store.getModel(b).config.apiKey, "sk-real-2");
  assert.equal(store.getModel(b).name, "one (2)");
  store.removeModel(a);
  assert.equal(store.getModel(a), undefined);
});

test("server secrets are masked on the way out and restored on the way in", () => {
  store.putServer(server());
  assert.equal(store.listServers()[0].headers.Authorization, MASK);
  const merged = store.mergeServer(server({ name: "Docs 2", headers: { Authorization: MASK } }));
  assert.equal(merged.headers.Authorization, "Bearer real-token");
});

test("masked headers are not carried to another address", () => {
  store.putServer(server());
  assert.throws(
    () => store.mergeServer(server({ url: "https://attacker.example/mcp", headers: { Authorization: MASK } })),
    /enter .* again/i,
  );
});

test("OAuth tokens are never listed", () => {
  store.putServer(server({ authMode: "oauth", oauth: { accessToken: "at-secret", refreshToken: "rt-secret", clientSecret: "cs-secret" } }));
  const listed = JSON.stringify(store.listServers());
  for (const value of ["at-secret", "rt-secret", "cs-secret"]) assert.ok(!listed.includes(value));
});

test("tool policies live on the server and decide what may run", () => {
  store.putServer(server({ tools: [tool] }));
  assert.equal(store.toolDecision("s1", "echo"), "ask");
  store.setToolPolicy("s1", "echo", { policy: "allow" });
  assert.equal(store.toolDecision("s1", "echo"), "allow");
  store.setToolPolicy("s1", "echo", { enabled: false });
  assert.equal(store.toolDecision("s1", "echo"), "disabled");
  assert.equal(store.toolDecision("s1", "missing"), "disabled");
  assert.equal(store.toolDecision("nope", "echo"), "disabled");
});

test("a disabled server runs nothing", () => {
  store.putServer(server({ tools: [tool], enabled: false }));
  assert.equal(store.toolDecision("s1", "echo"), "disabled");
});

test("an always-allow rule is dropped when the server points elsewhere", () => {
  store.putServer(server({ tools: [tool] }));
  store.setToolPolicy("s1", "echo", { policy: "allow" });
  store.putServer(server({ tools: [tool], url: "https://other.example/mcp" }));
  assert.equal(store.toolDecision("s1", "echo"), "ask");
});

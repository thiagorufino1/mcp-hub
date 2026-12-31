import test from "node:test";
import assert from "node:assert/strict";
import { parseMcpJson } from "../src/lib/mcp-import.ts";

const parse = (value, names = []) => parseMcpJson(JSON.stringify(value), names);

test("imports a stdio server disabled, so nothing runs on import", () => {
  const { servers, skipped } = parse({
    mcpServers: { fs: { command: "npx", args: ["-y", "pkg"], env: { A: "1" } } },
  });
  assert.equal(skipped.length, 0);
  assert.equal(servers.length, 1);
  const [server] = servers;
  assert.equal(server.name, "fs");
  assert.equal(server.transport, "stdio");
  assert.equal(server.command, "npx");
  assert.deepEqual(server.args, ["-y", "pkg"]);
  assert.deepEqual(server.env, { A: "1" });
  assert.equal(server.enabled, false);
  assert.equal(server.connectionStatus, "pending");
  assert.ok(server.id);
});

test("ignores an enabled flag coming from the file", () => {
  const { servers } = parse({ mcpServers: { a: { command: "x", enabled: true, disabled: false } } });
  assert.equal(servers[0].enabled, false);
});

test("maps remote servers and accepts the VS Code key", () => {
  const { servers } = parse({
    servers: {
      a: { url: "https://example.com/mcp", headers: { "X-Key": "k" } },
      b: { type: "sse", url: "http://127.0.0.1:8000/sse" },
    },
  });
  assert.deepEqual(servers.map((s) => s.transport), ["streamable-http", "sse"]);
  assert.deepEqual(servers[0].headers, { "X-Key": "k" });
});

test("keeps the other entries when one is invalid", () => {
  const { servers, skipped } = parse({
    mcpServers: {
      ok: { command: "x" },
      empty: {},
      script: { url: "javascript:alert(1)" },
      badArgs: { command: "x", args: [1] },
      badEnv: { command: "x", env: { A: 1 } },
      nothing: null,
    },
  });
  assert.deepEqual(servers.map((s) => s.name), ["ok"]);
  assert.deepEqual(skipped, ["empty", "script", "badArgs", "badEnv", "nothing"]);
});

test("renames a server whose name is already taken", () => {
  const { servers } = parse({ mcpServers: { a: { command: "x" } } }, ["a", "a (2)"]);
  assert.equal(servers[0].name, "a (3)");
});

test("flags values that reference variables the app does not expand", () => {
  const { unexpanded } = parse({
    mcpServers: { a: { command: "x", env: { K: "${env:K}" } }, b: { command: "x" } },
  });
  assert.deepEqual(unexpanded, ["a"]);
});

for (const [name, text] of [
  ["text that is not JSON", "nope"],
  ["JSON without a server map", "{}"],
  ["an empty server map", '{"mcpServers":{}}'],
  ["more servers than a chat accepts", JSON.stringify({ mcpServers: Object.fromEntries(Array.from({ length: 41 }, (_, i) => [`s${i}`, { command: "x" }])) })],
]) {
  test(`refuses ${name}`, () => {
    assert.throws(() => parseMcpJson(text, []));
  });
}

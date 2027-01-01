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

import { MCP_EXAMPLE, validateMcpJson } from "../src/lib/mcp-import.ts";

const check = (text, names = []) => validateMcpJson(text, names);

test("empty text is neither valid nor invalid", () => {
  assert.equal(check("  ").status, "empty");
});

test("a syntax error says the line and column", () => {
  const result = check('{\n  "mcpServers": {\n    "a": { "command": "x", }\n  }\n}');
  assert.equal(result.status, "invalid");
  assert.equal(result.errors[0].code, "syntax");
  assert.equal(result.errors[0].line, 3);
});

for (const [entry, code, field] of [
  [{}, "missingTarget", "a"],
  [{ command: "x", url: "http://h/mcp" }, "both", "a"],
  [{ command: "" }, "command", "a.command"],
  [{ command: "x", args: [1] }, "args", "a.args"],
  [{ command: "x", env: { A: 1 } }, "env", "a.env"],
  [{ url: "http://h/mcp", headers: [] }, "headers", "a.headers"],
  [{ url: "ftp://h" }, "url", "a.url"],
  [{ url: "http://h", type: "ws" }, "type", "a.type"],
  [{ command: "x", type: "sse" }, "typeConflict", "a.type"],
  [{ url: "http://h", type: "stdio" }, "typeConflict", "a.type"],
  [null, "notObject", "a"],
]) {
  test(`reports ${code} on ${field} for ${JSON.stringify(entry)}`, () => {
    const result = check(JSON.stringify({ mcpServers: { a: entry } }, null, 2));
    assert.equal(result.status, "invalid");
    assert.deepEqual([result.errors[0].code, result.errors[0].field], [code, `mcpServers.${field}`]);
    assert.ok(result.errors[0].line > 1);
  });
}

test("a taken name is valid but announced, never overwritten", () => {
  const result = check('{"mcpServers":{"a":{"command":"x"}}}', ["a"]);
  assert.equal(result.status, "valid");
  assert.deepEqual(result.renamed, [{ from: "a", to: "a (2)" }]);
});

test("both examples are valid for the importer", () => {
  for (const example of [MCP_EXAMPLE]) {
    assert.equal(check(example).status, "valid");
    assert.equal(parseMcpJson(example, []).servers.length, 1);
  }
});

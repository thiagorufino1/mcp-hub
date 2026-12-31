import test from "node:test";
import assert from "node:assert/strict";
import { rejectUnsafeApiRequest } from "../src/lib/local-api-request.ts";

function post(headers) {
  return new Request("http://127.0.0.1:3000/api/mcp/inspect", {
    method: "POST",
    headers: { host: "127.0.0.1:3000", "content-type": "application/json", ...headers },
    body: "{}",
  });
}

for (const [name, headers] of [
  ["the app's own page", { origin: "http://127.0.0.1:3000", "sec-fetch-site": "same-origin" }],
  ["a local client without Origin", {}],
  ["localhost", { host: "localhost:3000", origin: "http://localhost:3000" }],
  ["IPv6 loopback", { host: "[::1]:3000", origin: "http://[::1]:3000" }],
  ["a charset parameter", { "content-type": "application/json; charset=utf-8" }],
]) {
  test(`local API accepts ${name}`, () => {
    assert.equal(rejectUnsafeApiRequest(post(headers)), undefined);
  });
}

for (const [name, headers, status] of [
  ["a rebound host name", { host: "attacker.example:3000" }, 403],
  ["a LAN address", { host: "192.168.0.10:3000" }, 403],
  ["a look-alike host", { host: "127.0.0.1.attacker.example" }, 403],
  ["a foreign origin", { origin: "https://attacker.example" }, 403],
  ["another local app's origin", { origin: "http://127.0.0.1:8080" }, 403],
  ["an opaque origin", { origin: "null" }, 403],
  ["a cross-site request", { "sec-fetch-site": "cross-site" }, 403],
  ["a text/plain body", { "content-type": "text/plain" }, 415],
  ["a look-alike content type", { "content-type": "application/jsonp" }, 415],
]) {
  test(`local API rejects ${name}`, () => {
    assert.equal(rejectUnsafeApiRequest(post(headers))?.status, status);
  });
}

function withToken(t, token) {
  process.env.MCP_HUB_TOKEN = token;
  t.after(() => delete process.env.MCP_HUB_TOKEN);
}

const TOKEN = "a".repeat(43);

test("local API accepts the session token", (t) => {
  withToken(t, TOKEN);
  assert.equal(rejectUnsafeApiRequest(post({ "x-mcp-hub-token": TOKEN })), undefined);
});

for (const [name, headers] of [
  ["a request without the session token", {}],
  ["a wrong session token", { "x-mcp-hub-token": "b".repeat(43) }],
  ["a truncated session token", { "x-mcp-hub-token": TOKEN.slice(1) }],
]) {
  test(`local API rejects ${name}`, (t) => {
    withToken(t, TOKEN);
    assert.equal(rejectUnsafeApiRequest(post(headers))?.status, 401);
  });
}

/** One test per defect confirmed in the review before release. */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import http from "node:http";
import test from "node:test";

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";

import { renewOAuth, withClient } from "../src/lib/mcp-client.ts";
import { discoverMcpOAuth, exchangeMcpOAuthCode, refreshMcpOAuthToken } from "../src/lib/mcp-oauth.ts";
import { getServer, putServer, resetStore } from "../src/lib/store.ts";
import { slimToolOutputs } from "../src/lib/tool-outputs.ts";

async function serve(t, handler) {
  const server = http.createServer((request, response) => handler(request, response, `http://127.0.0.1:${server.address().port}`));
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => (server.closeAllConnections(), server.close()));
  return `http://127.0.0.1:${server.address().port}`;
}

const json = (response, body, status = 200) => {
  response.writeHead(status, { "content-type": "application/json" });
  response.end(JSON.stringify(body));
};

const bodyOf = (request) =>
  new Promise((resolve) => {
    let text = "";
    request.on("data", (chunk) => (text += chunk)).on("end", () => resolve(new URLSearchParams(text)));
  });

test("two requests at once spend a rotating refresh token once, and the new one is kept", async (t) => {
  resetStore();
  let calls = 0;
  const base = await serve(t, (request, response) => {
    calls += 1;
    setTimeout(() => json(response, { access_token: "a2", refresh_token: "r2", expires_in: 3600 }), 30);
  });
  const server = {
    id: "s", name: "S", transport: "streamable-http", authMode: "oauth", url: `${base}/mcp`, enabled: true, tools: [], connectionStatus: "pending",
    oauth: { clientId: "c", refreshToken: "r1", accessToken: "a1", tokenEndpoint: `${base}/token`, grantedAt: 1 },
  };
  putServer(server);
  const stale = { ...server, oauth: { ...server.oauth } };
  const [first, second] = await Promise.all([renewOAuth(server), renewOAuth(stale)]);
  assert.equal(calls, 1);
  assert.equal(first.refreshToken, "r2");
  assert.equal(second.refreshToken, "r2");
  assert.equal(getServer("s").oauth.refreshToken, "r2");
  // A copy read before the renewal gets the live token instead of spending the dead one.
  assert.equal((await renewOAuth(stale)).refreshToken, "r2");
  assert.equal(calls, 1);
});

test("an old tool result reaches the model as its text, even when the tool is gone", () => {
  const output = { text: "x", forModel: "42", raw: { big: "y".repeat(1000) } };
  const [message] = slimToolOutputs([{ role: "assistant", parts: [{ type: "dynamic-tool", state: "output-available", output }, { type: "text", text: "ok" }] }]);
  assert.deepEqual(message.parts[0].output, { forModel: "42" });
  assert.equal(message.parts[1].text, "ok");
});

test("closing an HTTP connection also ends the session on the server", async (t) => {
  resetStore();
  const methods = [];
  const sessions = new Map();
  const base = await serve(t, async (request, response) => {
    methods.push(request.method);
    let transport = sessions.get(request.headers["mcp-session-id"]);
    if (!transport) {
      transport = new StreamableHTTPServerTransport({ sessionIdGenerator: randomUUID, onsessioninitialized: (id) => sessions.set(id, transport) });
      await new McpServer({ name: "t", version: "1" }).connect(transport);
    }
    await transport.handleRequest(request, response);
  });
  const server = { id: "h", name: "H", transport: "streamable-http", url: `${base}/mcp`, enabled: true, tools: [], env: {}, headers: {} };
  await withClient(server, "test", async (client) => client.ping());
  assert.ok(methods.includes("DELETE"), methods.join());
});

const discoveryHandler = (request, response, base) => {
  const path = new URL(request.url, base).pathname;
  if (path === "/.well-known/oauth-protected-resource/tenant/mcp") return json(response, { resource: `${base}/tenant/mcp`, authorization_servers: [`${base}/tenant`] });
  if (path === "/.well-known/oauth-protected-resource") return json(response, { resource: `${base}/other`, authorization_servers: [`${base}/other`] });
  if (path === "/.well-known/oauth-authorization-server/tenant") {
    return json(response, { issuer: `${base}/tenant`, authorization_endpoint: `${base}/tenant/authorize`, token_endpoint: `${base}/tenant/token`, code_challenge_methods_supported: ["S256"] });
  }
  if (path.startsWith("/.well-known/")) {
    response.writeHead(200, { "content-type": "text/html" });
    return response.end("<html></html>");
  }
  response.writeHead(401);
  response.end();
};

test("discovery reads the address of this server before the root one, and skips pages", async (t) => {
  const base = await serve(t, discoveryHandler);
  const discovery = await discoverMcpOAuth(`${base}/tenant/mcp`);
  assert.equal(discovery.tokenEndpoint, `${base}/tenant/token`);
});

test("both token requests say which server the token is for", async (t) => {
  const seen = [];
  const base = await serve(t, async (request, response) => {
    seen.push((await bodyOf(request)).get("resource"));
    json(response, { access_token: "a", refresh_token: "r" });
  });
  const resource = `${base}/mcp`;
  await exchangeMcpOAuthCode(`${base}/token`, { mcpUrl: resource, resource, clientId: "c", code: "k", codeVerifier: "v", redirectUri: "http://127.0.0.1/cb" });
  await refreshMcpOAuthToken({ clientId: "c", refreshToken: "r", tokenEndpoint: `${base}/token`, resource }, resource);
  assert.deepEqual(seen, [resource, resource]);
});

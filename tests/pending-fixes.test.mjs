/** The items the release review left open. */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import http from "node:http";
import test from "node:test";

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";

import { prepareAttachments } from "../src/lib/attachments.ts";
import { translateError } from "../src/lib/error-messages.ts";
import { trimHistory } from "../src/lib/history.ts";
import { closeChatSession, executeMcpTool } from "../src/lib/mcp-client.ts";
import { putServer, resetStore } from "../src/lib/store.ts";

test("calls of the chat share one MCP session, which ends when it is closed", async (t) => {
  resetStore();
  const seen = { initialize: 0, deleted: 0 };
  const sessions = new Map();
  const listener = http.createServer(async (request, response) => {
    // No standing stream: closing it under the test server raises an error of the server's own.
    if (request.method === "GET") return void response.writeHead(405).end();
    let transport = sessions.get(request.headers["mcp-session-id"]);
    if (request.method === "DELETE") seen.deleted += 1;
    if (!transport) {
      seen.initialize += 1;
      let count = 0;
      transport = new StreamableHTTPServerTransport({ sessionIdGenerator: randomUUID, enableJsonResponse: true, onsessioninitialized: (id) => sessions.set(id, transport) });
      const server = new McpServer({ name: "t", version: "1" });
      server.registerTool("next", {}, () => ({ content: [{ type: "text", text: String((count += 1)) }] }));
      await server.connect(transport);
    }
    await transport.handleRequest(request, response);
  });
  await new Promise((resolve) => listener.listen(0, "127.0.0.1", resolve));
  t.after(() => (listener.closeAllConnections(), listener.close()));
  const server = { id: "h", name: "H", transport: "streamable-http", url: `http://127.0.0.1:${listener.address().port}/mcp`, enabled: true, tools: [{ name: "next" }], env: {}, headers: {} };
  putServer(server);

  const first = await executeMcpTool(server, "next", {}, "chat");
  const second = await executeMcpTool(server, "next", {}, "chat");
  assert.deepEqual([first.content[0].text, second.content[0].text], ["1", "2"]);
  assert.equal(seen.initialize, 1);
  await closeChatSession("h");
  assert.equal(seen.deleted, 1);

  // A session the server forgot is replaced, without repeating a call.
  await executeMcpTool(server, "next", {}, "chat");
  sessions.clear();
  const again = await executeMcpTool(server, "next", {}, "chat");
  assert.equal(again.content[0].text, "1");
  await closeChatSession("h");
});

const text = (role, value) => ({ role, parts: [{ type: "text", text: value }] });

test("a long conversation drops whole old turns and keeps the last one", () => {
  const messages = [text("user", "a".repeat(100)), text("assistant", "b".repeat(100)), text("user", "c".repeat(100)), text("assistant", "d"), text("user", "e")];
  const cut = trimHistory(messages, 300);
  assert.equal(cut.dropped, true);
  assert.deepEqual(cut.messages.map((message) => message.parts[0].text[0]), ["c", "d", "e"]);
  assert.equal(trimHistory(messages, 10_000).dropped, false);
  assert.deepEqual(trimHistory(messages, 1).messages.map((message) => message.parts[0].text), ["e"]);
});

test("an image sent earlier does not break a model that cannot read images", async () => {
  const image = { type: "file", mediaType: "image/png", filename: "a.png", url: `data:image/png;base64,${Buffer.from([0x89, 0x50, 0x4e, 0x47]).toString("base64")}` };
  const old = [{ role: "user", parts: [image] }, text("assistant", "ok"), text("user", "go on")];
  const [first] = await prepareAttachments(old, "deepseek");
  assert.equal(first.parts[0].type, "text");
  assert.match(first.parts[0].text, /a\.png/);
  await assert.rejects(prepareAttachments([{ role: "user", parts: [image] }], "deepseek"), /cannot read images/);
});

test("server messages are shown in the language of the app", () => {
  assert.equal(translateError("Unknown MCP server.", "en"), "Unknown MCP server.");
  assert.equal(translateError("Unknown MCP server.", "pt-BR"), "Servidor MCP desconhecido.");
  assert.equal(translateError('Tool "add" is turned off on server "Calc".', "pt-BR"), 'A ferramenta "add" está desativada no servidor "Calc".');
  assert.equal(translateError("quota exceeded", "pt-BR"), "quota exceeded");
});

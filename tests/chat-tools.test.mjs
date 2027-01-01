import assert from "node:assert/strict";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { buildToolConversationContent, resolveLiveMcpServers } from "../src/lib/chat-tools.ts";
import { putServer, resetStore } from "../src/lib/store.ts";

const script = fileURLToPath(new URL("./fixtures/mcp-test-server.mjs", import.meta.url));
const saved = {
  id: "calc", name: "Calc", transport: "stdio", command: process.execPath, args: [script], env: {},
  enabled: true, connectionStatus: "connected", tools: [{ name: "add" }], lastCheckedAt: "0",
};

test("a server checked in the background while the chat checks it stays in the request", async () => {
  resetStore();
  putServer({ ...saved });
  const pending = resolveLiveMcpServers(["calc"]);
  // The app's own periodic check stores a new object before this one finishes.
  putServer({ ...saved, lastCheckedAt: String(Date.now()) });
  assert.deepEqual((await pending).map((server) => server.id), ["calc"]);
});

test("a server turned off while it is checked leaves the request", async () => {
  resetStore();
  putServer({ ...saved });
  const pending = resolveLiveMcpServers(["calc"]);
  putServer({ ...saved, enabled: false, connectionStatus: "pending", tools: [] });
  assert.deepEqual(await pending, []);
});

test("a structured result the server also wrote as text reaches the model once", () => {
  const data = { city: "Natal", days: [1, 2] };
  // What the MCP specification asks of servers: the same data as structured content and as JSON text.
  const content = [{ type: "text", text: JSON.stringify(data) }];
  assert.equal(buildToolConversationContent({ content, structuredContent: data }), JSON.stringify(data));
  // With no text at all, the structured content is the text.
  assert.equal(buildToolConversationContent({ content: [], structuredContent: data }), JSON.stringify(data, null, 2));
});

test("structured content that says more than the text is still sent", () => {
  const result = buildToolConversationContent({ content: [{ type: "text", text: "2 days found" }], structuredContent: { days: [1, 2] } });
  assert.match(result, /^2 days found/);
  assert.match(result, /"days"/);
});

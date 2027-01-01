import test from "node:test";
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { clearMcpLog, readMcpLog, recordMcpFailure, tapTransport } from "../src/lib/mcp-log.ts";

async function connect(serverId, secrets = []) {
  const server = new McpServer({ name: "s", version: "1" });
  server.registerTool("echo", { inputSchema: { text: z.string(), apiKey: z.string().optional() } }, ({ text }) => ({
    content: [{ type: "text", text }],
  }));
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await server.connect(serverSide);
  const client = new Client({ name: "c", version: "1" }, { capabilities: {} });
  await client.connect(tapTransport(clientSide, serverId, secrets));
  return client;
}

const call = (serverId) => readMcpLog(serverId).find((entry) => entry.method === "tools/call");

test("pairs each request with its response and duration", async () => {
  const client = await connect("a");
  const result = await client.callTool({ name: "echo", arguments: { text: "hi" } });
  assert.equal(result.content[0].text, "hi");
  const entry = call("a");
  assert.equal(entry.request.params.arguments.text, "hi");
  assert.equal(entry.response.result.content[0].text, "hi");
  assert.equal(typeof entry.durationMs, "number");
  assert.ok(readMcpLog("a").some((item) => item.method === "initialize"));
});

test("masks secret fields and configured secret values", async () => {
  const client = await connect("b", ["s3cr3t-value"]);
  await client.callTool({ name: "echo", arguments: { text: "key is s3cr3t-value", apiKey: "abc" } });
  const entry = call("b");
  assert.equal(entry.request.params.arguments.apiKey, "***");
  assert.equal(entry.response.result.content[0].text, "key is ***");
  assert.doesNotMatch(JSON.stringify(readMcpLog("b")), /s3cr3t/);
});

test("marks a tool error reported by the server", async () => {
  const client = await connect("c");
  await client.callTool({ name: "missing", arguments: {} }).catch(() => undefined);
  assert.ok(call("c").error);
});

test("records connection failures, keeps a bounded log and clears it", () => {
  for (let i = 0; i < 250; i += 1) recordMcpFailure("d", "connect", new Error(`boom ${i}`));
  const log = readMcpLog("d");
  assert.equal(log.length, 200);
  assert.equal(log.at(-1).error, "boom 249");
  clearMcpLog("d");
  assert.equal(readMcpLog("d").length, 0);
});

test("routine health checks do not push tool calls out of the log", () => {
  recordMcpFailure("e", "tools/call", new Error("kept"));
  for (let i = 0; i < 500; i += 1) recordMcpFailure("e", "tools/list", new Error("routine"), [], "check");
  const log = readMcpLog("e");
  assert.equal(log[0].method, "tools/call");
  assert.equal(log.filter((entry) => entry.method === "tools/list").length, 40);
});

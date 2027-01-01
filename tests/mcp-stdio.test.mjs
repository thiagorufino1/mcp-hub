import test from "node:test";
import assert from "node:assert/strict";
import { inspectMcpServer } from "../src/lib/mcp-client.ts";

test("a STDIO server that dies while starting says why, without its secrets", async () => {
  const { server } = await inspectMcpServer(
    {
      id: "dies", name: "dies", enabled: true, transport: "stdio", command: process.execPath,
      args: ["-e", "console.error('missing setting', process.env.API_KEY); process.exit(1)"],
      env: { API_KEY: "SEKRET-123456" }, headers: {}, tools: [],
    },
    "test",
  );
  assert.equal(server.connectionStatus, "error");
  assert.match(server.errorMessage, /missing setting/);
  assert.doesNotMatch(server.errorMessage, /SEKRET-123456/);
});

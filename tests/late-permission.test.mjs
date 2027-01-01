import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { closeChatSession, executeMcpTool } from "../src/lib/mcp-client.ts";
import { putServer, resetStore, setToolPolicy } from "../src/lib/store.ts";

const script = fileURLToPath(new URL("./fixtures/mcp-test-server.mjs", import.meta.url));
const server = { id: "late", name: "Late", enabled: true, transport: "stdio", command: process.execPath, args: [script], env: {}, tools: [{ name: "echo", description: "Echo", inputSchema: {} }], connectionStatus: "pending" };

test.beforeEach(() => {
  resetStore();
  putServer(server);
});
test.afterEach(() => closeChatSession(server.id));

test("a tool turned off while the connection opens does not run", async () => {
  const running = executeMcpTool(server, "echo", { message: "x" }, "chat");
  setToolPolicy(server.id, "echo", { enabled: false });
  await assert.rejects(running, /turned off/);
});

test("the caller's permission check runs after the connection, before the call", async () => {
  let permitted = true;
  const running = executeMcpTool(server, "echo", { message: "x" }, "chat", undefined, () => {
    if (!permitted) throw new Error("permission changed");
  });
  permitted = false;
  await assert.rejects(running, /permission changed/);
});

test("the screen accepts a backup as large as the server does", () => {
  const read = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), "utf8");
  for (const path of ["components/playground/backup-panel.tsx", "app/api/backup/route.ts"]) {
    assert.match(read(path), /MAX_BACKUP_SIZE/, path);
  }
});

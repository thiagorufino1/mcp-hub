import assert from "node:assert/strict";
import test from "node:test";

import { mcpHealth } from "../src/lib/mcp-health.ts";

const server = (connectionStatus, enabled = true) => ({ enabled, connectionStatus });

test("summarizes the enabled servers only", () => {
  assert.equal(mcpHealth([]), "off");
  assert.equal(mcpHealth([server("error", false)]), "off");
  assert.equal(mcpHealth([server("connected"), server("error", false)]), "ok");
  assert.equal(mcpHealth([server("connected"), server("pending")]), "pending");
  assert.equal(mcpHealth([server("pending"), server("error")]), "error");
});

import { serverStatus } from "../src/lib/mcp-health.ts";

test("a server is only shown as connected when a check really happened", () => {
  const server = { enabled: true, connectionStatus: "connected", lastCheckedAt: "1" };
  assert.equal(serverStatus(server, false), "connected");
  assert.equal(serverStatus({ ...server, lastCheckedAt: undefined }, false), "untested");
  assert.equal(serverStatus({ ...server, enabled: false }, false), "disabled");
  assert.equal(serverStatus({ ...server, connectionStatus: "error" }, false), "error");
  assert.equal(serverStatus({ ...server, connectionStatus: "pending" }, false), "untested");
  assert.equal(serverStatus(server, true), "testing");
});

import assert from "node:assert/strict";
import test from "node:test";

import { splitToolName } from "../src/lib/tool-policy.ts";

test("a call from a server that is off still shows the server and the tool", () => {
  assert.deepEqual(splitToolName("calc__add"), { server: "calc", tool: "add" });
  assert.deepEqual(splitToolName("calc__read__all"), { server: "calc", tool: "read__all" });
  assert.deepEqual(splitToolName("add"), { server: "MCP", tool: "add" });
});

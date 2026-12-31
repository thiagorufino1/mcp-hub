import test from "node:test";
import assert from "node:assert/strict";

import { claimApprovals, resolvePolicy, toolFingerprint, toolFunctionName } from "../src/lib/tool-policy.ts";

const tool = { name: "delete_file", description: "Deletes a file", inputSchema: { type: "object" } };

test("a tool with no saved choice asks", () => {
  assert.equal(resolvePolicy(undefined, tool), "ask");
});

test("an always-allow choice is kept while the tool is unchanged", () => {
  assert.equal(resolvePolicy({ policy: "allow", fingerprint: toolFingerprint(tool) }, tool), "allow");
});

test("always-allow falls back to ask when the server changes the tool", () => {
  const saved = { policy: "allow", fingerprint: toolFingerprint(tool) };
  assert.equal(resolvePolicy(saved, { ...tool, description: "Deletes everything" }), "ask");
});

test("a block survives changes to the tool", () => {
  assert.equal(resolvePolicy({ policy: "block", fingerprint: "old" }, tool), "block");
});

test("function names are safe for providers and at most 64 characters", () => {
  const name = toolFunctionName("server-1", "do.something/now".repeat(8));
  assert.match(name, /^[a-zA-Z0-9_]+$/);
  assert.equal(name.length, 64);
});

const answered = (id, state = "approval-responded") => [
  { role: "assistant", parts: [{ type: "dynamic-tool", state, approval: { id, approved: true } }] },
];

test("an approval can only be used once", () => {
  const used = new Set();
  assert.equal(claimApprovals(answered("a1"), used), true);
  assert.equal(claimApprovals(answered("a1"), used), false);
});

test("finished tool calls in the history are not treated as replays", () => {
  const used = new Set(["a1"]);
  assert.equal(claimApprovals(answered("a1", "output-available"), used), true);
});

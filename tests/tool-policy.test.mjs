import test from "node:test";
import assert from "node:assert/strict";
import { convertToModelMessages } from "ai";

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
  const name = toolFunctionName({ id: "server-1", name: "9 Ótimo servidor!" }, "do.something/now".repeat(8));
  assert.match(name, /^[a-zA-Z_][a-zA-Z0-9_]*$/);
  assert.equal(name.length, 64);
});

test("function names carry the server name, and its id only when two names would clash", () => {
  const a = { id: "5f7715b7-c426", name: "MCP Teste" };
  const b = { id: "9a00aaaa-1111", name: "mcp-teste" };
  assert.equal(toolFunctionName(a, "add", [a]), "MCP_Teste__add");
  assert.notEqual(toolFunctionName(a, "add", [a, b]), toolFunctionName(b, "add", [a, b]));
  assert.match(toolFunctionName(a, "add", [a, b]), /^MCP_Teste_[0-9a-z]{1,6}__add$/);
});

// Claims are made on what the SDK will really receive, so the tests convert the same way.
const part = (id, state, extra = {}) => ({
  type: "dynamic-tool",
  toolName: "echo",
  toolCallId: "call-" + id,
  state,
  input: {},
  approval: { id, approved: true },
  ...extra,
});
const user = { role: "user", parts: [{ type: "text", text: "go" }] };
const converted = (...messages) =>
  convertToModelMessages([user, ...messages], { ignoreIncompleteToolCalls: true });
const reply = (...parts) => ({ role: "assistant", parts: [{ type: "step-start" }, ...parts] });

test("an approval can only be used once", async () => {
  const used = new Set();
  const messages = await converted(reply(part("a1", "approval-responded")));
  assert.equal(claimApprovals(messages, used), true);
  assert.equal(claimApprovals(messages, used), false);
});

test("finished tool calls in the history are not treated as replays", async () => {
  const used = new Set(["a1"]);
  const done = part("a1", "output-available", { output: "ok" });
  assert.equal(claimApprovals(await converted(reply(done)), used), true);
});

test("the next approval of the same reply is accepted", async () => {
  const used = new Set(["a1"]);
  const done = part("a1", "output-available", { output: "ok" });
  const messages = await converted({
    role: "assistant",
    parts: [{ type: "step-start" }, done, { type: "step-start" }, part("a2", "approval-responded")],
  });
  assert.equal(claimApprovals(messages, used), true);
  assert.deepEqual([...used], ["a1", "a2"]);
});

test("a call reported as unfinished never reaches the model, so nothing runs", async () => {
  for (const state of ["approval-requested", "input-available"]) {
    const messages = await converted(reply(part("a1", state)));
    assert.equal(messages.some((message) => message.role === "tool"), false, state);
  }
});

test("a used approval is refused when an empty reply is put after it", async () => {
  const messages = await converted(reply(part("a1", "approval-responded")), { role: "assistant", parts: [] });
  assert.equal(claimApprovals(messages, new Set(["a1"])), false);
});

import { isToolEnabled, withEnabled, withoutDisabledTools } from "../src/lib/tool-policy.ts";

test("a tool is off when disabled or blocked, and turning it back on keeps its rule", () => {
  const tool = { name: "a" };
  assert.equal(isToolEnabled(undefined), true);
  assert.equal(isToolEnabled({ policy: "block", fingerprint: "" }), false);
  const off = withEnabled({ policy: "allow", fingerprint: "f" }, tool, false);
  assert.equal(isToolEnabled(off), false);
  assert.deepEqual([withEnabled(off, tool, true).policy, isToolEnabled(withEnabled(off, tool, true))], ["allow", true]);
  assert.equal(withEnabled({ policy: "block", fingerprint: "f" }, tool, true).policy, "ask");
});

test("disabled tools are removed before anything is told to the model", () => {
  const servers = [{ id: "s", tools: [{ name: "keep" }, { name: "drop" }] }];
  const [server] = withoutDisabledTools(servers, { "s/drop": { policy: "allow", fingerprint: "", disabled: true } });
  assert.deepEqual(server.tools.map((t) => t.name), ["keep"]);
});

import { groupPolicy, isReadOnlyTool, policyKey as groupKey, toolFingerprint as groupPrint } from "../src/lib/tool-policy.ts";

test("only a tool the server declares as read-only, and not destructive, is listed as read-only", () => {
  assert.equal(isReadOnlyTool({ readOnly: true }), true);
  assert.equal(isReadOnlyTool({ readOnly: true, isDestructive: true }), false);
  assert.equal(isReadOnlyTool({ readOnly: false }), false);
  assert.equal(isReadOnlyTool({}), false);
});

test("a group shows one rule only when every tool in it has that rule", () => {
  const tools = [{ name: "a" }, { name: "b" }];
  const allow = (tool) => ({ policy: "allow", fingerprint: groupPrint(tool) });
  assert.equal(groupPolicy("s", tools, {}), "ask");
  assert.equal(groupPolicy("s", tools, { [groupKey("s", "a")]: allow(tools[0]), [groupKey("s", "b")]: allow(tools[1]) }), "allow");
  assert.equal(groupPolicy("s", tools, { [groupKey("s", "a")]: allow(tools[0]) }), "mixed");
});

test("the same approval sent twice in one message is refused", async () => {
  const messages = await converted(reply(part("a1", "approval-responded")));
  const last = messages[messages.length - 1];
  last.content = [...last.content, ...last.content];
  assert.equal(claimApprovals(messages, new Set()), false);
});

test("an approval is refused when what it was asked for has changed, and is not spent", async () => {
  const used = new Set();
  const messages = await converted(reply(part("a1", "approval-responded")));
  assert.equal(claimApprovals(messages, used, (id, name) => id === "a1" && name === "echo" && false), false);
  assert.equal(used.size, 0);
  assert.equal(claimApprovals(messages, used, (id, name) => id === "a1" && name === "echo"), true);
});

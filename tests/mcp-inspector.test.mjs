import test from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import * as inspector from "../src/lib/mcp-inspector.ts";
import { readMcpLog } from "../src/lib/mcp-log.ts";
import * as store from "../src/lib/store.ts";

const script = fileURLToPath(new URL("./fixtures/mcp-test-server.mjs", import.meta.url));
const config = (extra = {}) => ({
  id: "t1", name: "Test", enabled: true, transport: "stdio", command: process.execPath, args: [script],
  env: {}, tools: [], connectionStatus: "pending", ...extra,
});

test.beforeEach(() => {
  store.resetStore();
  store.putServer(config());
});
test.afterEach(() => inspector.closeSession("t1"));

test("connects and reports what the server is and offers", async () => {
  const snapshot = await inspector.connect("t1");
  assert.deepEqual(snapshot.info, { name: "test-server", version: "9.9.9" });
  assert.match(snapshot.protocolVersion, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(snapshot.transport, "stdio");
  assert.ok(snapshot.capabilities.tools);
  assert.deepEqual(snapshot.tools.map((tool) => tool.name), ["echo"]);
  assert.deepEqual(snapshot.resources.map((item) => item.uri), ["test://readme"]);
  assert.deepEqual(snapshot.templates.map((item) => item.uriTemplate), ["test://items/{id}"]);
  assert.deepEqual(snapshot.prompts.map((item) => item.name), ["greet"]);
  assert.ok(readMcpLog("t1").some((entry) => entry.source === "inspector" && entry.method === "initialize"));
});

test("a tool that asks runs only once approved, with the arguments that were shown", async () => {
  await inspector.connect("t1");
  const args = { message: "ab", times: 2 };
  const asked = await inspector.callTool("t1", "echo", args);
  assert.ok(asked.approvalId);
  assert.ok(!readMcpLog("t1").some((entry) => entry.method === "tools/call"));

  args.message = "changed after asking";
  const done = await inspector.approveCall("t1", asked.approvalId);
  assert.equal(done.result.content[0].text, "abab");
  await assert.rejects(inspector.approveCall("t1", asked.approvalId), /expired|unknown/i);
});

test("an allowed tool runs at once and a disabled one never does", async () => {
  await inspector.connect("t1");
  store.setToolPolicy("t1", "echo", { policy: "allow" });
  assert.equal((await inspector.callTool("t1", "echo", { message: "x" })).result.content[0].text, "x");
  store.setToolPolicy("t1", "echo", { enabled: false });
  await assert.rejects(inspector.callTool("t1", "echo", { message: "x" }), /turned off/);
});

test("an approval does not survive the tool being turned off", async () => {
  await inspector.connect("t1");
  const { approvalId } = await inspector.callTool("t1", "echo", { message: "x" });
  store.setToolPolicy("t1", "echo", { enabled: false });
  await assert.rejects(inspector.approveCall("t1", approvalId), /turned off/);
});

test("arguments are checked against the schema before anything is sent", async () => {
  await inspector.connect("t1");
  await assert.rejects(inspector.callTool("t1", "echo", { times: "two" }), /argument/i);
});

test("reads resources and templates and gets prompts", async () => {
  await inspector.connect("t1");
  assert.equal((await inspector.readResource("t1", { uri: "test://readme" })).contents[0].text, "hello");
  assert.equal((await inspector.readResource("t1", { template: "test://items/{id}", params: { id: "7" } })).contents[0].text, "item 7");
  assert.equal((await inspector.getPrompt("t1", "greet", { name: "Ana" })).messages[0].content.text, "Hello Ana");
});

test("a disabled, removed or changed server loses its session", async () => {
  await inspector.connect("t1");
  store.putServer({ ...store.getServer("t1"), enabled: false });
  await assert.rejects(inspector.ping("t1"), /enable/i);
  store.putServer(config({ args: [script, "--changed"] }));
  await assert.rejects(inspector.ping("t1"), /not connected/i);
});

test("an approval does not run a tool whose definition changed after it was shown", async () => {
  await inspector.connect("t1");
  const first = await inspector.callTool("t1", "echo", { message: "x" });
  const change = await inspector.callTool("t1", "echo", { message: "change the definition" });
  await inspector.approveCall("t1", change.approvalId);
  const calls = () => readMcpLog("t1").filter((entry) => entry.method === "tools/call").length;
  const before = calls();

  await assert.rejects(inspector.approveCall("t1", first.approvalId), /tool changed/i);
  assert.equal(calls(), before, "nothing was sent");

  // Once the screen has listed the tools again, the new definition can be approved.
  await inspector.discover("t1");
  const again = await inspector.callTool("t1", "echo", { message: "y" });
  assert.equal((await inspector.approveCall("t1", again.approvalId)).result.content[0].text, "y");
});

test("a list that fails does not show the secrets of the server", async () => {
  store.putServer(config({ env: { LEAK: "sk-leaked-value-123" } }));
  const snapshot = await inspector.connect("t1");
  assert.equal(snapshot.errors.length, 1);
  assert.match(snapshot.errors[0], /^prompts\/list: .*upstream refused/);
  assert.doesNotMatch(snapshot.errors[0], /sk-leaked-value-123/);
});

test("\"always allow\" on an approval that is refused saves nothing", async () => {
  await inspector.connect("t1");
  const first = await inspector.callTool("t1", "echo", { message: "x" });
  const change = await inspector.callTool("t1", "echo", { message: "change the definition" });
  await inspector.approveCall("t1", change.approvalId);

  await assert.rejects(inspector.approveCall("t1", first.approvalId, true), /tool changed/i);
  assert.deepEqual(store.listPolicies(), {});
  assert.ok((await inspector.callTool("t1", "echo", { message: "y" })).approvalId, "the next call still asks");
});

test("\"always allow\" on an approval that is accepted is saved for that definition", async () => {
  await inspector.connect("t1");
  const asked = await inspector.callTool("t1", "echo", { message: "x" });
  await inspector.approveCall("t1", asked.approvalId, true);
  assert.equal(store.toolDecision("t1", "echo"), "allow");
  assert.equal((await inspector.callTool("t1", "echo", { message: "y" })).result.content[0].text, "y");
});

test("\"always allow\" on a tool turned off while it waited saves no permission", async () => {
  await inspector.connect("t1");
  const { approvalId } = await inspector.callTool("t1", "echo", { message: "x" });
  store.setToolPolicy("t1", "echo", { enabled: false });
  await assert.rejects(inspector.approveCall("t1", approvalId, true), /turned off/);
  store.setToolPolicy("t1", "echo", { enabled: true });
  assert.equal(store.toolDecision("t1", "echo"), "ask");
});

// The real chat route, with a real MCP server over STDIO and a small stand-in for the model.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { createServer } from "node:http";
import { registerHooks } from "node:module";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

import { DefaultChatTransport, readUIMessageStream } from "ai";

// The route is written for the bundler: "@/" is src, and imports may leave the extension out.
const src = pathToFileURL(fileURLToPath(new URL("../src/", import.meta.url))).href;
registerHooks({
  resolve(specifier, context, next) {
    const ours = specifier.startsWith("@/") || (specifier.startsWith(".") && context.parentURL?.startsWith(src));
    if (!ours) return next(specifier, context);
    const url = new URL(specifier.replace(/^@\//, src), context.parentURL);
    return next(existsSync(fileURLToPath(url) + ".ts") ? `${url.href}.ts` : url.href, context);
  },
});

const { POST } = await import("../src/app/api/chat/route.ts");
const store = await import("../src/lib/store.ts");

// Asks for the first tool it was offered, then says "done" once it has the result.
const model = createServer((request, response) => {
  let body = "";
  request.on("data", (chunk) => (body += chunk));
  request.on("end", () => {
    const { messages, tools } = JSON.parse(body);
    response.writeHead(200, { "Content-Type": "text/event-stream" });
    const send = (delta, finish = null) =>
      response.write(`data: ${JSON.stringify({ id: "x", object: "chat.completion.chunk", created: 1, model: "fake", choices: [{ index: 0, delta, finish_reason: finish }] })}\n\n`);
    if (messages.at(-1).role === "user" && tools?.length) {
      send({ role: "assistant", tool_calls: [{ index: 0, id: `call_${Math.random().toString(36).slice(2)}`, type: "function", function: { name: tools[0].function.name, arguments: '{"message":"ok"}' } }] });
      send({}, "tool_calls");
    } else {
      send({ role: "assistant", content: "done" });
      send({}, "stop");
    }
    response.end("data: [DONE]\n\n");
  });
});

const script = fileURLToPath(new URL("./fixtures/mcp-test-server.mjs", import.meta.url));
const transport = new DefaultChatTransport({
  fetch: (_url, init) =>
    POST(new Request("http://127.0.0.1:3000/api/chat", { ...init, headers: { ...init.headers, host: "127.0.0.1:3000", "x-mcp-hub-token": "test-token" } })),
});

test.before(async () => {
  process.env.MCP_HUB_TOKEN = "test-token";
  await new Promise((done) => model.listen(0, "127.0.0.1", done));
});
test.after(() => model.close());
async function setUp() {
  store.resetStore();
  const modelId = store.saveModel({ name: "Fake", config: { provider: "ollama", baseUrl: `http://127.0.0.1:${model.address().port}`, model: "fake" } });
  store.putServer({ id: "t1", name: "Test", enabled: true, transport: "stdio", command: process.execPath, args: [script], env: {}, tools: [], connectionStatus: "pending" });
  return modelId;
}

/** One request of the conversation: what the screen holds goes in, the reply comes out. */
async function send(modelId, messages) {
  const stream = await transport.sendMessages({ chatId: "c", messages, trigger: "submit-message", messageId: undefined, abortSignal: undefined, body: { modelId, serverIds: ["t1"] } });
  let reply;
  const last = messages.at(-1);
  for await (const message of readUIMessageStream({ stream, message: last.role === "assistant" ? structuredClone(last) : undefined, terminateOnError: true })) reply = message;
  return last.role === "assistant" ? [...messages.slice(0, -1), reply] : [...messages, reply];
}

const question = [{ id: "u1", role: "user", parts: [{ type: "text", text: "run it" }] }];
const toolPart = (messages) => messages.at(-1).parts.find((part) => part.type.startsWith("tool-") || part.type === "dynamic-tool");
/** What the buttons of the card do: answer the request, "always" as the reason. */
function answer(messages, reason) {
  const next = structuredClone(messages);
  const part = toolPart(next);
  part.state = "approval-responded";
  part.approval = { ...part.approval, approved: true, ...(reason && { reason }) };
  return next;
}
const asksAgain = async (modelId) => toolPart(await send(modelId, question)).state === "approval-requested";

test("an accepted \"always allow\" saves the permission, and the next call runs unasked", async () => {
  const modelId = await setUp();
  const asked = await send(modelId, question);
  assert.equal(toolPart(asked).state, "approval-requested");
  assert.deepEqual(store.listPolicies(), {}, "asking saves nothing");

  const done = await send(modelId, answer(asked, "always"));
  assert.equal(toolPart(done).state, "output-available");
  assert.equal(store.toolDecision("t1", "echo"), "allow");
  assert.equal(await asksAgain(modelId), false);
});

test("\"allow once\" saves no permission", async () => {
  const modelId = await setUp();
  await send(modelId, answer(await send(modelId, question)));
  assert.deepEqual(store.listPolicies(), {});
});

test("\"always allow\" on a tool turned off while the card was open saves nothing", async () => {
  const modelId = await setUp();
  const asked = await send(modelId, question);
  store.setToolPolicy("t1", "echo", { enabled: false });

  await assert.rejects(send(modelId, answer(asked, "always")), /did not run/);

  store.setToolPolicy("t1", "echo", { enabled: true });
  assert.equal(store.toolDecision("t1", "echo"), "ask");
  assert.equal(await asksAgain(modelId), true);
});

test("\"always allow\" on an approval whose arguments were tampered with saves nothing", async () => {
  const modelId = await setUp();
  const forged = answer(await send(modelId, question), "always");
  toolPart(forged).input = { message: "something else" };
  await send(modelId, forged).catch(() => undefined);
  assert.deepEqual(store.listPolicies(), {});
});

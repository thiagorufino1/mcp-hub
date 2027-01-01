import assert from "node:assert/strict";
import { createServer } from "node:http";
import test from "node:test";

import { diagnoseModel, diagnoseServer, probableCause } from "../src/lib/diagnose.ts";

/** A Chat Completions provider that behaves as told. */
async function provider(handle) {
  const server = createServer((request, response) => {
    let body = "";
    request.on("data", (chunk) => (body += chunk));
    request.on("end", () => handle(JSON.parse(body || "{}"), response));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return { url: `http://127.0.0.1:${server.address().port}`, close: () => (server.closeAllConnections(), server.close()) };
}

const reply = (body, response, calls) => {
  if (body.stream) {
    response.writeHead(200, { "Content-Type": "text/event-stream" });
    response.write(`data: ${JSON.stringify({ id: "1", created: 0, model: "m", choices: [{ index: 0, delta: { role: "assistant", content: "ok" } }] })}\n\n`);
    return response.end("data: [DONE]\n\n");
  }
  response.writeHead(200, { "Content-Type": "application/json" });
  const message = calls && body.tools
    ? { role: "assistant", content: null, tool_calls: [{ id: "c1", type: "function", function: { name: "ping", arguments: "{}" } }] }
    : { role: "assistant", content: "ok" };
  response.end(JSON.stringify({ id: "1", created: 0, model: "m", choices: [{ index: 0, message, finish_reason: "stop" }] }));
};

const statuses = (report) => Object.fromEntries(report.steps.map((step) => [step.id, step.status]));
const ollama = (baseUrl) => ({ provider: "ollama", baseUrl, model: "m" });

test("passes every step of a model that answers, streams and calls tools", async () => {
  const fake = await provider((body, response) => reply(body, response, true));
  const report = await diagnoseModel(ollama(fake.url));
  fake.close();
  assert.deepEqual(statuses(report), { configuration: "passed", endpoint: "passed", auth: "passed", model: "passed", streaming: "passed", tools: "passed", latency: "passed" });
  assert.equal(report.overall, "passed");
});

test("warns about a model that does not call tools", async () => {
  const fake = await provider((body, response) => reply(body, response, false));
  const report = await diagnoseModel(ollama(fake.url));
  fake.close();
  assert.equal(statuses(report).tools, "warning");
  assert.equal(report.overall, "warning");
});

for (const [status, failed, cause] of [[401, "auth", "diag.cause.auth"], [404, "model", "diag.cause.notFound"]]) {
  test(`points at ${failed} for an HTTP ${status}`, async () => {
    const fake = await provider((body, response) => {
      response.writeHead(status, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ error: { message: "refused by provider" } }));
    });
    const report = await diagnoseModel(ollama(fake.url));
    fake.close();
    const step = report.steps.find((item) => item.status === "failed");
    assert.deepEqual([step.id, step.cause, report.overall], [failed, cause, "failed"]);
    assert.match(step.detail, /refused by provider/);
    assert.equal(statuses(report).streaming, "skipped");
  });
}

test("points at the endpoint when nothing answers there, or it is not an address", async () => {
  const report = await diagnoseModel(ollama("http://127.0.0.1:1"));
  assert.equal(statuses(report).endpoint, "failed");
  assert.equal(statuses((await diagnoseModel(ollama("not a url")))).configuration, "failed");
});

test("gives up on a provider that never answers", async () => {
  const fake = await provider(() => undefined);
  const report = await diagnoseModel(ollama(fake.url), { step: 300, total: 2000 });
  fake.close();
  const step = report.steps.find((item) => item.status === "failed");
  assert.equal(step.cause, "diag.cause.timeout");
});

test("never repeats the key in the report", async () => {
  const secret = "sk-very-secret-value-123";
  const fake = await provider((body, response) => {
    response.writeHead(401, { "Content-Type": "application/json" });
    response.end(JSON.stringify({ error: { message: `bad key ${secret}` } }));
  });
  const report = await diagnoseModel({ provider: "azure", endpoint: fake.url, apiKey: secret, deployment: "d", apiVersion: "2025-04-01-preview" });
  fake.close();
  assert.ok(!JSON.stringify(report).includes(secret));
});

const stdio = (code) => ({ id: "d1", name: "Local", enabled: true, transport: "stdio", command: process.execPath, args: ["-e", code], env: {}, headers: {}, tools: [], connectionStatus: "pending" });

test("reports the stage a STDIO server stops at", async () => {
  const report = await diagnoseServer(stdio("process.stderr.write('missing module'); process.exit(1)"));
  assert.equal(report.overall, "failed");
  const step = report.steps.find((item) => item.status === "failed");
  assert.equal(step.id, "connection");
  assert.match(step.detail, /missing module/);
  assert.equal(statuses(report).tools, "skipped");
});

test("runs through a working STDIO server without calling its tools", async () => {
  const code = `
    let buffer = "";
    const send = (id, result) => process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id, result }) + "\\n");
    process.stdin.on("data", (chunk) => {
      buffer += chunk;
      for (let at; (at = buffer.indexOf("\\n")) >= 0; ) {
        const message = JSON.parse(buffer.slice(0, at));
        buffer = buffer.slice(at + 1);
        if (message.method === "initialize") send(message.id, { protocolVersion: "2025-06-18", capabilities: { tools: {} }, serverInfo: { name: "demo", version: "1" } });
        else if (message.method === "tools/list") send(message.id, { tools: [{ name: "add", inputSchema: { type: "object" } }] });
        else if (message.method === "tools/call") process.exit(9);
        else if (message.id !== undefined) send(message.id, {});
      }
    });`;
  const report = await diagnoseServer(stdio(code));
  assert.deepEqual(statuses(report), { configuration: "passed", connection: "passed", auth: "skipped", handshake: "passed", capabilities: "passed", tools: "passed", resources: "skipped", prompts: "skipped", latency: "passed", shutdown: "passed" });
  assert.match(report.steps.find((item) => item.id === "handshake").detail, /2025-06-18/);
});

test("names a cause only for errors it knows", () => {
  assert.equal(probableCause(new Error("connect ECONNREFUSED 127.0.0.1:1")), "diag.cause.unreachable");
  assert.equal(probableCause(new Error("spawn nope ENOENT")), "diag.cause.command");
  assert.equal(probableCause(new Error("something odd")), undefined);
});

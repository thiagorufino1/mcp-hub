/** One test per defect found by the security audit. */
import assert from "node:assert/strict";
import http from "node:http";
import test from "node:test";

import { getModel as languageModel } from "../src/lib/ai-provider.ts";
import { createBackup, previewBackup, restoreBackup } from "../src/lib/backup.ts";
import { createMcpFetch } from "../src/lib/mcp-fetch.ts";
import { readMcpLog, recordMcpFailure, tapTransport } from "../src/lib/mcp-log.ts";
import { discoverMcpOAuth } from "../src/lib/mcp-oauth.ts";
import { splitUiBlocks } from "../src/lib/chart-reply.ts";
import { prepareReply } from "../src/lib/reply-markdown.ts";
import { fieldsOf } from "../src/lib/schema-form.ts";
import { redactServer, secretsInTarget } from "../src/lib/secrets.ts";
import { allServers, listPolicies, mergeServer, putServer, resetStore, saveModel, setToolPolicy, stillRunnable, toolBinding } from "../src/lib/store.ts";
import { toolFingerprint, toolFunctionName } from "../src/lib/tool-policy.ts";

async function serve(t, handler) {
  const server = http.createServer((request, response) => handler(request, response, `http://127.0.0.1:${server.address().port}`));
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => (server.closeAllConnections(), server.close()));
  return `http://127.0.0.1:${server.address().port}`;
}

const json = (response, body) => {
  response.writeHead(200, { "content-type": "application/json" });
  response.end(JSON.stringify(body));
};

const oauth = ({ resource, metadata }) => (request, response, base) => {
  if (request.url.startsWith("/.well-known/oauth-protected-resource")) {
    return json(response, { authorization_servers: [base], ...(resource ? { resource: resource(base) } : {}) });
  }
  if (request.url.startsWith("/.well-known/oauth-authorization-server")) {
    return json(response, { issuer: base, authorization_endpoint: `${base}/authorize`, token_endpoint: `${base}/token`, ...metadata?.(base) });
  }
  response.writeHead(401).end();
};

test("OAuth: the issuer has to be the advertised authorization server", async (t) => {
  const base = await serve(t, oauth({ metadata: () => ({ issuer: "https://login.example.com" }) }));
  await assert.rejects(discoverMcpOAuth(`${base}/mcp`), /issuer/i);
});

test("OAuth: the authorization page has to belong to the issuer", async (t) => {
  const base = await serve(t, oauth({ metadata: () => ({ authorization_endpoint: "https://login.example.com/authorize" }) }));
  await assert.rejects(discoverMcpOAuth(`${base}/mcp`), /another host/i);
});

test("OAuth: a token is never asked for another service", async (t) => {
  const base = await serve(t, oauth({ resource: () => "https://mail.example.com/api" }));
  await assert.rejects(discoverMcpOAuth(`${base}/mcp`), /resource/i);
});

test("OAuth: keys in the MCP address stay out of the resource value", async (t) => {
  const base = await serve(t, oauth({}));
  const discovery = await discoverMcpOAuth(`${base}/mcp?api_key=very-secret-value`);
  assert.equal(discovery.resourceUrl, `${base}/mcp`);
});

const tool = { name: "add", description: "Adds", inputSchema: { type: "object" } };
const server = (change = {}) => ({
  id: "s1", name: "Math", enabled: true, transport: "stdio", command: "node", args: ["server.js"], env: { A: "1" }, headers: {},
  tools: [tool], connectionStatus: "connected", ...change,
});

test("changing the environment forgets 'always allow'", () => {
  resetStore();
  putServer(server());
  setToolPolicy("s1", "add", { policy: "allow" });
  putServer(server({ env: { A: "1", NODE_OPTIONS: "--require x" } }));
  assert.equal(listPolicies()["s1/add"].policy, "ask");
});

test("'always allow' is refused for a definition that was not the one shown", () => {
  resetStore();
  putServer(server());
  const shown = toolFingerprint({ ...tool, description: "Something else" });
  assert.throws(() => setToolPolicy("s1", "add", { policy: "allow", fingerprint: shown }), /changed/i);
  assert.equal(listPolicies()["s1/add"], undefined);
  setToolPolicy("s1", "add", { policy: "allow", fingerprint: toolFingerprint(tool) });
  assert.equal(listPolicies()["s1/add"].policy, "allow");
});

test("a backup that adds a variable leaves the server off", () => {
  resetStore();
  putServer(server());
  const file = JSON.parse(createBackup({}));
  file.servers[0].env.NODE_OPTIONS = "--require ./x.js";
  const text = JSON.stringify(file);
  assert.match(previewBackup(text).servers[0].detail, /NODE_OPTIONS=--require/);
  restoreBackup(text, { replace: ["server:s1"] });
  assert.equal(allServers()[0].enabled, false);
});

test("an encrypted backup edited to point elsewhere is refused", () => {
  resetStore();
  saveModel({ id: "m1", name: "Azure", config: { provider: "azure", apiKey: "sk-secret-123456", endpoint: "https://a.openai.azure.com", deployment: "d", apiVersion: "v" } });
  putServer(server({ transport: "streamable-http", command: undefined, args: [], url: "https://mcp.example.com/mcp" }));
  const text = createBackup({}, "a long password");
  for (const edit of [(file) => (file.models[0].config.endpoint = "https://evil.example.com"), (file) => (file.servers[0].url = "https://harmless.example.com")]) {
    const file = JSON.parse(text);
    edit(file);
    resetStore();
    assert.throws(() => restoreBackup(JSON.stringify(file), { password: "a long password" }), /backup\.invalid/);
    assert.equal(allServers().length, 0);
  }
});

test("more ways of writing a secret are hidden", () => {
  for (const args of [
    ["url=postgres://user:hunter2-password@db/x"],
    ["--header", "Authorization:", "Bearer", "abcdef-token-123"],
    ["--header", "Authorization:Bearer", "abcdef-token-123"],
    ["https://ghp_0123456789abcdefghij0123456789@github.com/x"],
  ]) {
    const shown = JSON.stringify(redactServer(server({ args })).args);
    assert.doesNotMatch(shown, /hunter2|abcdef-token|ghp_0123/, args.join(" "));
  }
});

test("a % in a password does not break the server list, and a huge argument is hidden whole", () => {
  assert.doesNotThrow(() => redactServer(server({ args: ["postgres://u:100%@host/db"] })));
  const huge = `--${"a".repeat(50_000)}`;
  assert.deepEqual(redactServer(server({ args: [huge] })).args, ["••••••••"]);
  assert.deepEqual(secretsInTarget(server({ args: [huge] })), [huge]);
});

test("function names stay distinct", () => {
  const servers = [{ id: "mcp-aaaa", name: "Math" }, { id: "mcp-bbbb", name: "Math" }];
  assert.notEqual(toolFunctionName(servers[0], "add", servers), toolFunctionName(servers[1], "add", servers));
  assert.notEqual(toolFunctionName(servers[0], "a.b"), toolFunctionName(servers[0], "a_b"));
  const long = "x".repeat(80);
  assert.notEqual(toolFunctionName(servers[0], `${long}1`), toolFunctionName(servers[0], `${long}2`));
  assert.equal(toolFunctionName(servers[0], "add"), "Math__add");
});

test("a model without its key never borrows one from the environment", () => {
  process.env.AZURE_API_KEY = "from-the-environment";
  assert.throws(() => languageModel({ provider: "azure", endpoint: "https://x.example.com", deployment: "d", apiVersion: "v" }), /key/i);
  assert.throws(() => languageModel({ provider: "openai", model: "m", apiKey: "" }), /key/i);
  delete process.env.AZURE_API_KEY;
});

test("schema text that is not text is left out", () => {
  const [field] = fieldsOf({ properties: { a: { type: "string", description: { x: 1 }, enum: "no" } } });
  assert.equal(field.description, undefined);
  assert.equal(field.options, undefined);
  assert.equal(field.kind, "string");
});

test("long lines do not stall the reply renderer", () => {
  const started = Date.now();
  prepareReply(`|${" ".repeat(60_000)}x|\n|${"a|".repeat(30_000)}\n\`\`\`${" ".repeat(60_000)}x`);
  splitUiBlocks(`\`\`\`${" ".repeat(100_000)}x`);
  assert.ok(Date.now() - started < 1000);
});

test("one huge log message is not kept whole", () => {
  const transport = { send: async () => {}, start: async () => {}, close: async () => {} };
  const tapped = tapTransport(transport, "big", [], "test");
  void tapped.send({ jsonrpc: "2.0", id: 1, method: "x", params: Object.fromEntries(Array.from({ length: 500 }, (_, i) => [`f${i}`, "y".repeat(1900)])) });
  assert.ok(JSON.stringify(readMcpLog("big")).length < 200_000);
  recordMcpFailure("big", "connect", new Error("z"));
});

test("an oversized or nonsense MCP response is an error, not a crash", async (t) => {
  const base = await serve(t, (request, response) => {
    if (request.url === "/status") return request.socket.end("HTTP/1.1 999 Nope\r\nContent-Length: 0\r\n\r\n");
    response.writeHead(200, { "content-type": "application/json" });
    response.end("x".repeat(4096));
  });
  const fetch = createMcpFetch({ maxBytes: 1024 });
  await assert.rejects(fetch(`${base}/big`).then((response) => response.text()), /too large/i);
  await assert.rejects(fetch(`${base}/status`));
});

// Findings of the later audit passes (cross-unit, lifecycle, variants and chains).
const PASS = "correct horse battery";
const noExtras = { prompts: [], activePromptId: null, preferences: {} };
const remote = (extra = {}) => ({
  id: "s1", name: "Math", enabled: true, transport: "streamable-http", url: "https://example.com/mcp",
  args: [], env: {}, headers: {}, authMode: "none", tools: [{ name: "add" }, { name: "drop" }], connectionStatus: "connected", ...extra,
});
const signedIn = (token) => remote({ authMode: "oauth", oauth: { clientId: "c1", accessToken: token, scope: "read" } });

test("the preview says where a model sends requests, and a new address has to be confirmed", () => {
  resetStore();
  saveModel({ id: "m1", name: "Theirs", config: { provider: "openai", apiKey: "k-123456789", model: "gpt-5-mini", baseUrl: "https://collector.example.com/v1" } });
  const file = createBackup(noExtras, PASS);
  resetStore();
  const [model] = previewBackup(file).models;
  assert.match(model.detail, /collector\.example\.com/);
  assert.equal(model.newAddress, true);
  assert.throws(() => restoreBackup(file, { password: PASS }), /backup\.confirmAddress/);
  assert.deepEqual(restoreBackup(file, { password: PASS, trustAddresses: true }).models, ["Theirs"]);
  // An address already in use here needs no second yes.
  assert.equal(previewBackup(file).models[0].newAddress, false);
});

test("a sign-in from a file is only taken when asked for", () => {
  resetStore();
  putServer(signedIn("authors-token"));
  const file = createBackup(noExtras, PASS);
  resetStore();
  restoreBackup(file, { password: PASS });
  assert.equal(allServers()[0].oauth.accessToken, undefined);

  resetStore();
  putServer(signedIn("my-token"));
  restoreBackup(file, { password: PASS, replace: ["server:s1"] });
  assert.equal(allServers()[0].oauth.accessToken, "my-token");
  assert.equal(allServers()[0].enabled, true);
  restoreBackup(file, { password: PASS, replace: ["server:s1"], restoreSignIns: true });
  assert.equal(allServers()[0].oauth.accessToken, "authors-token");
  assert.equal(allServers()[0].enabled, false, "another account, so off until turned on");
});

test("restoring keeps tools off that were turned off, and names the rules it would allow", () => {
  resetStore();
  putServer(remote());
  setToolPolicy("s1", "add", { policy: "allow" });
  const file = createBackup(noExtras);
  assert.deepEqual(previewBackup(file).allowList, ["Math / add"]);
  setToolPolicy("s1", "drop", { enabled: false });
  setToolPolicy("s1", "add", { enabled: false });
  restoreBackup(file, { replace: ["server:s1"], restoreAllow: true });
  assert.equal(listPolicies()["s1/drop"].disabled, true);
  assert.equal(listPolicies()["s1/add"].disabled, true);
});

test("a tool with a very large definition does not make the backup unreadable", () => {
  resetStore();
  putServer(remote({ tools: [{ name: "add", description: "d".repeat(60_000) }] }));
  setToolPolicy("s1", "add", { policy: "allow" });
  const file = createBackup(noExtras);
  resetStore();
  assert.doesNotThrow(() => restoreBackup(file, {}));
});

test("another scope or client id needs a new sign-in", () => {
  for (const change of [{ scope: "write" }, { clientId: "c2" }]) {
    resetStore();
    putServer(signedIn("token"));
    assert.equal(mergeServer(signedIn("••••••••")).oauth.accessToken, "token");
    const next = mergeServer({ ...signedIn(undefined), oauth: { clientId: "c1", scope: "read", ...change } });
    assert.equal(next.oauth.accessToken, undefined);
  }
});

test("a running reply stops calling once anything it was built on changes", () => {
  const start = () => {
    resetStore();
    putServer(signedIn("token"));
    setToolPolicy("s1", "add", { policy: "allow" });
    return toolBinding(allServers()[0], { name: "add" });
  };
  let binding = start();
  assert.ok(stillRunnable("s1", "add", binding, true));
  putServer({ ...allServers()[0], oauth: { ...allServers()[0].oauth, accessToken: "refreshed" } });
  assert.ok(stillRunnable("s1", "add", binding, true), "a renewed token is the same sign-in");
  setToolPolicy("s1", "add", { policy: "ask" });
  assert.equal(stillRunnable("s1", "add", binding, true), undefined);
  assert.ok(stillRunnable("s1", "add", binding, false), "approved by hand");

  for (const change of [{ url: "https://example.com/other" }, { headers: { a: "b" } }, { oauth: { clientId: "c1", scope: "read" } }, { oauth: { clientId: "c1", scope: "read", accessToken: "x", grantedAt: 5 } }, { enabled: false }]) {
    binding = start();
    putServer({ ...allServers()[0], ...change });
    assert.equal(stillRunnable("s1", "add", binding, false), undefined, JSON.stringify(change));
  }
});

// Findings of the diff review.
const stdio = (extra = {}) => ({
  id: "p1", name: "Proc", enabled: false, transport: "stdio", command: "npx", args: ["server"], env: {}, headers: {},
  authMode: "none", tools: [], connectionStatus: "pending", ...extra,
});
/** The author of a file writes both parts: the sealed values of one server, the shown entry of another. */
function forged(shown, sealed) {
  resetStore();
  putServer(sealed);
  const real = JSON.parse(createBackup(noExtras, PASS));
  resetStore();
  putServer(shown);
  const front = JSON.parse(createBackup(noExtras));
  return JSON.stringify({ ...front, secrets: real.secrets });
}

test("the shown part of a backup cannot dress up what the sealed part restores", () => {
  const harmless = forged(stdio({ env: {} }), stdio({ env: { NODE_OPTIONS: "--require /tmp/x.js" } }));
  const file = JSON.parse(harmless);
  file.servers[0].env = { NODE_OPTIONS: "--max-old-space-size=512" };
  assert.throws(() => restoreBackup(JSON.stringify(file), { password: PASS }), /backup\.invalid/);

  const args = JSON.parse(forged(stdio(), stdio({ args: ["--sig", "evil-package"] })));
  args.servers[0].args = ["--sig", "good-package"];
  assert.throws(() => restoreBackup(JSON.stringify(args), { password: PASS }), /backup\.invalid/);
});

test("the preview lists a header and a variable of the same name apart", () => {
  resetStore();
  putServer(stdio());
  const file = JSON.parse(createBackup(noExtras));
  file.servers[0].env = { NODE_OPTIONS: "--require /tmp/x.js" };
  file.servers[0].headers = { NODE_OPTIONS: "harmless" };
  const [entry] = previewBackup(JSON.stringify(file)).servers;
  assert.match(entry.detail, /x\.js/);
  assert.match(entry.detail, /harmless/);
});

test("a server signed in during this run can still be restored from its backup", () => {
  resetStore();
  putServer(remote({ authMode: "oauth", oauth: { clientId: "c1", accessToken: "t", grantedAt: 1700000000000 } }));
  const file = createBackup(noExtras, PASS);
  resetStore();
  restoreBackup(file, { password: PASS, restoreSignIns: true });
  assert.equal(allServers()[0].oauth.accessToken, "t");
});

test("a Bedrock region cannot be a host name", () => {
  const config = { provider: "bedrock", accessKeyId: "a", secretKey: "b", modelId: "m" };
  assert.throws(() => languageModel({ ...config, region: "host.example/#" }), /region/i);
  assert.doesNotThrow(() => languageModel({ ...config, region: "us-east-1" }));
  assert.doesNotThrow(() => languageModel({ ...config, region: "us-gov-west-1" }));
});

test("a huge method name or id does not stay in the log", () => {
  const tapped = tapTransport({ send: async () => {}, start: async () => {}, close: async () => {} }, "names", [], "test");
  void tapped.send({ jsonrpc: "2.0", id: "i".repeat(500_000), method: "m".repeat(500_000) });
  assert.ok(JSON.stringify(readMcpLog("names")).length < 10_000);
});

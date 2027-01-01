import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { createMcpFetch } from "../src/lib/mcp-fetch.ts";

async function serve(t, handler) {
  const server = http.createServer(handler);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  return `http://127.0.0.1:${server.address().port}`;
}
const redirect = (location, status = 307) => (req, res) => (res.writeHead(status, { Location: location }), res.end());

test("refuses cloud metadata and link-local destinations, also behind a name", async () => {
  const guarded = createMcpFetch({ resolve: async () => [{ address: "169.254.169.254", family: 4 }] });
  for (const url of ["http://169.254.169.254/latest", "http://[fe80::1]/", "http://[::ffff:169.254.169.254]/", "https://sneaky.example/mcp"]) {
    await assert.rejects(guarded(url), /Blocked MCP destination/, url);
  }
  await assert.rejects(guarded("file:///etc/passwd"), /Blocked MCP destination/);
});

test("reaches local servers and follows a redirect within the same origin", async (t) => {
  let received;
  const base = await serve(t, async (req, res) => {
    if (req.url === "/mcp") return redirect("/mcp/")(req, res);
    let body = "";
    for await (const chunk of req) body += chunk;
    received = { method: req.method, body, key: req.headers["x-api-key"] };
    res.end("ok");
  });
  const response = await createMcpFetch()(`${base}/mcp`, { method: "POST", body: "{}", headers: { "x-api-key": "k" } });
  assert.equal(await response.text(), "ok");
  assert.deepEqual(received, { method: "POST", body: "{}", key: "k" });
});

test("never carries headers to another origin", async (t) => {
  let hits = 0;
  const other = await serve(t, (req, res) => (hits++, res.end()));
  const base = await serve(t, redirect(`${other}/steal`));
  await assert.rejects(createMcpFetch()(`${base}/mcp`, { headers: { "x-api-key": "k" } }), /redirect/i);
  assert.equal(hits, 0);
});

test("says which address did not answer, and why", async () => {
  const server = http.createServer();
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  await new Promise((resolve) => server.close(resolve));
  await assert.rejects(createMcpFetch()(`http://127.0.0.1:${port}/mcp?key=secret`), (error) => {
    assert.match(error.message, new RegExp(`Could not reach http://127\\.0\\.0\\.1:${port}/mcp \\(ECONNREFUSED\\)`));
    assert.doesNotMatch(error.message, /secret/);
    return true;
  });
});

test("connects to the very address it checked, so a name cannot change in between", async (t) => {
  const base = await serve(t, (req, res) => res.end("pinned"));
  const port = new URL(base).port;
  let lookups = 0;
  const guarded = createMcpFetch({
    resolve: async () => (lookups++ === 0 ? [{ address: "127.0.0.1", family: 4 }] : [{ address: "169.254.169.254", family: 4 }]),
  });
  // `.invalid` never resolves for real: only the checked answer can reach the server.
  assert.equal(await (await guarded(`http://rebind.invalid:${port}/`)).text(), "pinned");
  assert.equal(lookups, 1);
});

test("credentials are not sent in clear text beyond this machine", async () => {
  const guarded = createMcpFetch({ hasCredentials: true, resolve: async () => [{ address: "192.168.1.20", family: 4 }] });
  await assert.rejects(guarded("http://intranet.example/mcp"), /HTTPS/);
});

test("credentials still reach a server on this machine over HTTP, and a stream arrives in parts", async (t) => {
  const base = await serve(t, (req, res) => {
    res.writeHead(200, { "content-type": "text/event-stream" });
    res.write("data: one\n\n");
  });
  const controller = new AbortController();
  const response = await createMcpFetch({ hasCredentials: true })(`${base}/mcp`, { signal: controller.signal });
  const { value } = await response.body.getReader().read();
  assert.equal(new TextDecoder().decode(value), "data: one\n\n");
  controller.abort();
});

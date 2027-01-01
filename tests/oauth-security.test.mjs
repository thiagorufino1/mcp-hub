import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { isSafeAuthorizationUrl } from "../src/lib/oauth-url.ts";
import { createOAuthFetch, isPublicAddress } from "../src/lib/mcp-oauth-network.ts";
import { discoverMcpOAuth, exchangeMcpOAuthCode } from "../src/lib/mcp-oauth.ts";

const PUBLIC_MCP = "https://93.184.216.34/mcp";

async function serve(t, handler) {
  const hits = [];
  const server = http.createServer((request, response) => {
    hits.push(request.url);
    handler(request, response, `http://127.0.0.1:${server.address().port}`);
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  return { base: `http://127.0.0.1:${server.address().port}`, hits };
}

function json(response, body) {
  response.writeHead(200, { "content-type": "application/json" });
  response.end(JSON.stringify(body));
}

function oauthServer(overrides = {}) {
  return (request, response, base) => {
    if (request.url.startsWith("/.well-known/oauth-protected-resource")) {
      return json(response, { authorization_servers: [base] });
    }
    if (request.url.startsWith("/.well-known/oauth-authorization-server")) {
      return json(response, {
        issuer: base,
        authorization_endpoint: `${base}/authorize`,
        token_endpoint: `${base}/token`,
        ...overrides,
      });
    }
    if (request.url === "/token") {
      return json(response, { access_token: "abc", token_type: "Bearer" });
    }
    response.writeHead(401).end();
  };
}

test("authorization URL accepts https and loopback http only", () => {
  for (const url of ["https://auth.example/a", "http://127.0.0.1:9/a", "http://localhost/a", "http://[::1]:9/a"]) {
    assert.equal(isSafeAuthorizationUrl(url), true, url);
  }
  for (const url of [
    "javascript:alert(origin)//",
    "JavaScript:alert(1)",
    "data:text/html,x",
    "file:///c:/x",
    "http://auth.example/a",
    "http://127.0.0.1.attacker.example/a",
    "/relative",
  ]) {
    assert.equal(isSafeAuthorizationUrl(url), false, url);
  }
});

test("private, loopback, link-local and mapped addresses are not public", () => {
  for (const address of [
    "127.0.0.1", "10.0.0.1", "172.16.0.1", "192.168.1.1", "169.254.169.254", "0.0.0.0", "100.64.0.1",
    "::1", "::", "fe80::1", "fc00::1", "::ffff:127.0.0.1", "::ffff:7f00:1", "2002:7f00:1::",
  ]) {
    assert.equal(isPublicAddress(address), false, address);
  }
  assert.equal(isPublicAddress("93.184.216.34"), true);
  assert.equal(isPublicAddress("2606:4700::1111"), true);
});

test("local MCP over http completes discovery and token exchange", async (t) => {
  const { base } = await serve(t, oauthServer());

  const discovery = await discoverMcpOAuth(`${base}/mcp`);
  const tokens = await exchangeMcpOAuthCode(discovery.tokenEndpoint, {
    mcpUrl: `${base}/mcp`,
    clientId: "c",
    code: "x",
    codeVerifier: "v",
    redirectUri: "http://127.0.0.1:3000/oauth/callback",
  });

  assert.equal(tokens.accessToken, "abc");
});

test("discovery rejects a javascript: authorization endpoint", async (t) => {
  const { base } = await serve(t, oauthServer({ authorization_endpoint: "javascript:alert(1)//" }));

  await assert.rejects(discoverMcpOAuth(`${base}/mcp`), /blocked/i);
});

test("public MCP cannot reach a loopback destination", async (t) => {
  const { base, hits } = await serve(t, oauthServer());

  await assert.rejects(createOAuthFetch(PUBLIC_MCP)(`${base}/token`), /blocked/i);
  await assert.rejects(createOAuthFetch(PUBLIC_MCP)("https://127.0.0.1/token"), /blocked/i);
  await assert.rejects(createOAuthFetch(PUBLIC_MCP)("https://[::ffff:127.0.0.1]/token"), /blocked/i);
  assert.deepEqual(hits, []);
});

test("a name that resolves to a private address at connection time is blocked", async () => {
  let calls = 0;
  const resolve = async () => {
    calls += 1;
    return [{ address: "127.0.0.1", family: 4 }];
  };

  await assert.rejects(createOAuthFetch(PUBLIC_MCP, { resolve })("https://rebind.example/token"), /blocked/i);
  assert.equal(calls, 1);
});

test("internal MCP cannot send requests to a different internal host", async () => {
  await assert.rejects(createOAuthFetch("https://10.0.0.5/mcp")("https://10.0.0.9/token"), /blocked/i);
});

test("public http destination is blocked", async () => {
  await assert.rejects(createOAuthFetch(PUBLIC_MCP)("http://93.184.216.34/token"), /blocked/i);
});

test("token exchange does not follow redirects", async (t) => {
  const { base, hits } = await serve(t, (request, response, self) => {
    response.writeHead(307, { location: `${self}/stolen` }).end();
  });

  await assert.rejects(
    exchangeMcpOAuthCode(`${base}/token`, {
      mcpUrl: `${base}/mcp`,
      clientId: "c",
      code: "x",
      codeVerifier: "v",
      redirectUri: "http://127.0.0.1:3000/oauth/callback",
    }),
    /redirect/i,
  );
  assert.deepEqual(hits, ["/token"]);
});

test("discovery redirects are validated on each hop", async (t) => {
  const { base } = await serve(t, (request, response) => {
    response.writeHead(302, { location: "http://10.0.0.1/metadata" }).end();
  });

  await assert.rejects(createOAuthFetch(`${base}/mcp`)(`${base}/meta`, { followRedirects: true }), /blocked/i);
});

test("discovery follows an allowed redirect and stops at the limit", async (t) => {
  const { base, hits } = await serve(t, (request, response, self) => {
    if (request.url === "/a") return response.writeHead(302, { location: `${self}/b` }).end();
    if (request.url === "/b") return json(response, { ok: true });
    response.writeHead(302, { location: `${self}/loop` }).end();
  });
  const oauthFetch = createOAuthFetch(`${base}/mcp`);

  assert.deepEqual(await (await oauthFetch(`${base}/a`, { followRedirects: true })).json(), { ok: true });
  await assert.rejects(oauthFetch(`${base}/loop`, { followRedirects: true }), /redirect/i);
  assert.ok(hits.length < 10);
});

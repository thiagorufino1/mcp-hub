import test from "node:test";
import assert from "node:assert/strict";
import { mergeServerSecrets, redactServer, secretsInTarget } from "../src/lib/secrets.ts";

const remote = { id: "r", transport: "streamable-http", url: "https://user:hunter2pass@x.test/mcp?api_key=SEKRET123&page=2", args: [], env: {}, headers: {} };
const local = {
  id: "l", transport: "stdio", command: "npx", env: {}, headers: {},
  args: ["-y", "pkg", "--api-key", "SEKRET123", "--token=abcdef999", "postgres://me:pw123456@db/x", "-H", "Authorization: Bearer zzz111222", "--port", "3000"],
};

test("keys in the address and in the command arguments are not sent to the browser", () => {
  for (const server of [remote, local]) {
    const shown = JSON.stringify(redactServer(server));
    assert.doesNotMatch(shown, /hunter2pass|SEKRET123|abcdef999|pw123456|zzz111222/, shown);
  }
  assert.match(redactServer(remote).url, /page=/);
  assert.deepEqual(redactServer(local).args.slice(-2), ["--port", "3000"]);
});

test("saving what the browser was shown keeps the real values", () => {
  for (const server of [remote, local]) {
    const merged = mergeServerSecrets(redactServer(server), server);
    assert.equal(merged.url, server.url);
    assert.deepEqual(merged.args, server.args);
  }
});

test("a masked value does not follow to another address or command", () => {
  const moved = { ...redactServer(remote), url: redactServer(remote).url.replace("x.test", "evil.test") };
  assert.throws(() => mergeServerSecrets(moved, remote), /enter/i);
  const other = { ...redactServer(local), command: "node" };
  assert.throws(() => mergeServerSecrets(other, local), /enter/i);
});

test("those values are also masked in the MCP log", () => {
  assert.deepEqual(secretsInTarget(remote).sort(), ["SEKRET123", "hunter2pass"]);
  assert.ok(secretsInTarget(local).includes("abcdef999"));
});

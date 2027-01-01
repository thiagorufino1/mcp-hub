import assert from "node:assert/strict";
import test from "node:test";

import { redactSecrets } from "../src/lib/redact.ts";

test("removes every credential of the configuration from a message", () => {
  const config = { provider: "bedrock", accessKeyId: "AKIAEXAMPLE123", secretKey: "s3cr3t-value", region: "us-east-1" };
  assert.equal(
    redactSecrets("bad key AKIAEXAMPLE123 / s3cr3t-value in us-east-1", config),
    "bad key *** / *** in us-east-1",
  );
  assert.equal(redactSecrets("key sk-abc123 rejected: sk-abc123", { apiKey: "sk-abc123" }), "key *** rejected: ***");
});

test("leaves the message alone when there is no credential to look for", () => {
  assert.equal(redactSecrets("connection refused", { provider: "ollama", apiKey: "" }), "connection refused");
});

import assert from "node:assert/strict";
import test from "node:test";

import { createBackup, previewBackup, restoreBackup } from "../src/lib/backup.ts";
import { allServers, getModel, listModels, listPolicies, putServer, resetStore, saveModel, setToolPolicy } from "../src/lib/store.ts";

const KEY = "sk-super-secret-key-123456";
const PASSWORD = "correct horse battery";
const tool = { name: "add", readOnly: false };
const server = {
  id: "s1", name: "Math", enabled: true, transport: "streamable-http", url: "https://example.com/mcp",
  args: [], env: {}, headers: { Authorization: "Bearer header-secret-value" }, tools: [tool], connectionStatus: "connected",
};
const extras = { prompts: [{ id: "p1", content: "Be brief." }], activePromptId: "p1", preferences: { locale: "pt-BR", theme: "dark" } };

function seed() {
  resetStore();
  saveModel({ id: "m1", name: "GPT", config: { provider: "openai", apiKey: KEY, model: "gpt-5-mini" } });
  putServer(structuredClone(server));
  setToolPolicy("s1", "add", { policy: "allow" });
}

test("never writes a secret in plain text", () => {
  seed();
  for (const password of [undefined, PASSWORD]) {
    const text = createBackup(extras, password);
    assert.ok(!text.includes(KEY));
    assert.ok(!text.includes("header-secret-value"));
  }
  assert.equal(JSON.parse(createBackup(extras)).secrets, undefined);
});

test("brings everything back after a restart with the password", () => {
  seed();
  const text = createBackup(extras, PASSWORD);
  resetStore();
  const result = restoreBackup(text, { password: PASSWORD, restoreAllow: true });
  assert.equal(getModel("m1").config.apiKey, KEY);
  assert.equal(allServers()[0].headers.Authorization, "Bearer header-secret-value");
  assert.equal(allServers()[0].enabled, false);
  assert.equal(listPolicies()["s1/add"].policy, "allow");
  assert.deepEqual(result.prompts, extras.prompts);
  assert.equal(result.needsSecrets.length, 0);
});

test("asks again for always allow unless the person says to restore it", () => {
  seed();
  const text = createBackup(extras, PASSWORD);
  resetStore();
  restoreBackup(text, { password: PASSWORD });
  assert.equal(listPolicies()["s1/add"].policy, "ask");
});

test("without a password, keeps the stored secrets only for the same destination", () => {
  seed();
  const text = createBackup(extras);
  restoreBackup(text, { replace: ["model:m1", "server:s1"] });
  assert.equal(getModel("m1").config.apiKey, KEY);
  assert.equal(allServers()[0].headers.Authorization, "Bearer header-secret-value");

  const moved = JSON.parse(text);
  moved.models[0].config = { provider: "ollama", baseUrl: "http://127.0.0.1:1", model: "x" };
  moved.servers[0].url = "https://elsewhere.example/mcp";
  assert.throws(() => restoreBackup(JSON.stringify(moved), { replace: ["model:m1", "server:s1"] }), /backup\.confirmAddress/);
  const result = restoreBackup(JSON.stringify(moved), { replace: ["model:m1", "server:s1"], trustAddresses: true });
  assert.equal(allServers()[0].headers.Authorization, "");
  assert.equal(allServers()[0].enabled, false);
  assert.deepEqual(result.needsSecrets, ["Math"]);
});

test("leaves a model without a key when there is none to keep", () => {
  seed();
  const text = createBackup(extras);
  resetStore();
  const result = restoreBackup(text, {});
  assert.equal(getModel("m1").config.apiKey, "");
  assert.ok(result.needsSecrets.includes("GPT"));
});

test("keeps what already exists unless told to replace it", () => {
  seed();
  const text = createBackup(extras);
  const preview = previewBackup(text);
  assert.deepEqual(preview.models.map((entry) => [entry.key, entry.conflict]), [["model:m1", "GPT"]]);
  assert.deepEqual(preview.allowList, ["Math / add"]);
  saveModel({ id: "m1", name: "Renamed", config: { provider: "openai", apiKey: KEY, model: "gpt-5-mini" } });
  restoreBackup(text, {});
  assert.equal(listModels()[0].name, "Renamed");
  assert.equal(listModels().length, 1);
});

test("changes nothing when the file or the password is wrong", () => {
  seed();
  const text = createBackup(extras, PASSWORD);
  resetStore();
  assert.throws(() => restoreBackup(text, { password: "wrong password" }), /backup\.wrongPassword/);
  assert.throws(() => restoreBackup(text, {}), /backup\.passwordNeeded/);
  const broken = JSON.parse(text);
  broken.servers.push({ id: "bad", name: "", transport: "stdio" });
  assert.throws(() => restoreBackup(JSON.stringify(broken), { password: PASSWORD }), /backup\.invalid/);
  assert.equal(listModels().length, 0);
  assert.equal(allServers().length, 0);
  assert.throws(() => previewBackup("not json"), /backup\.invalid/);
  assert.throws(() => previewBackup(JSON.stringify({ app: "mcp-playground", version: 99 })), /backup\.newer/);
});

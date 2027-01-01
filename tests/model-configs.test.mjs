import test from "node:test";
import assert from "node:assert/strict";
import { modelName, uniqueName } from "../src/lib/model-configs.ts";

test("the model of a configuration is named per provider", () => {
  assert.equal(modelName({ provider: "azure", deployment: "d" }), "d");
  assert.equal(modelName({ provider: "bedrock", modelId: "m" }), "m");
  assert.equal(modelName({ provider: "openai", model: "g" }), "g");
});

test("a repeated name gets a number", () => {
  assert.equal(uniqueName("A", [{ name: "a" }, { name: "A (2)" }]), "A (3)");
});

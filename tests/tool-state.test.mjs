import assert from "node:assert/strict";
import test from "node:test";

import { toolState } from "../src/lib/tool-state.ts";

test("tells apart a call that waits for the user from one that is running", () => {
  assert.equal(toolState({ approval: {} }, true), "waiting");
  assert.equal(toolState({ approval: { approved: true } }, true), "running");
  assert.equal(toolState({}, true), "running");
});

test("reports how a call ended", () => {
  assert.equal(toolState({ result: { text: "ok" } }, false), "done");
  assert.equal(toolState({ result: { text: "no", isError: true } }, false), "failed");
  assert.equal(toolState({ result: "boom", isError: true }, false), "failed");
  assert.equal(toolState({ approval: { approved: false } }, false), "denied");
  assert.equal(toolState({ approval: { approved: false }, result: "denied", isError: true }, false), "denied");
});

test("a call left behind by a stopped or abandoned reply is cancelled", () => {
  assert.equal(toolState({}, false), "cancelled");
  assert.equal(toolState({ approval: {} }, false), "cancelled");
});

import assert from "node:assert/strict";
import test from "node:test";

import { errorText } from "../src/lib/error-text.ts";

test("the sentence is taken out of however many layers of JSON carry it", () => {
  assert.equal(errorText('{"error":"Ask again."}'), "Ask again.");
  assert.equal(errorText({ code: "AI_APICallError", message: '{"error":"Ask again."}', statusCode: 409 }), "Ask again.");
  assert.equal(errorText(JSON.stringify({ message: "Quota exceeded" })), "Quota exceeded");
});

test("a result without text never reads as [object Object]", () => {
  assert.equal(errorText({ error: "Denied" }), "Denied");
  assert.equal(errorText({ text: "record not found", isError: true }), "record not found");
  assert.equal(errorText({ status: 3 }), '{"status":3}');
  assert.equal(errorText("plain words"), "plain words");
  assert.equal(errorText("42"), "42");
});

import test from "node:test";
import assert from "node:assert/strict";
import { coerceArgs, fieldsOf, parseFieldValue } from "../src/lib/schema-form.ts";

const schema = {
  type: "object",
  required: ["name"],
  properties: {
    name: { type: "string", description: "Who" },
    count: { type: "integer" },
    ratio: { type: ["number", "null"] },
    on: { type: "boolean" },
    color: { enum: ["red", 2] },
    tags: { type: "array" },
    free: { anyOf: [{ type: "string" }, { type: "object" }] },
  },
};

test("describes one field per property, required ones marked", () => {
  assert.deepEqual(
    fieldsOf(schema).map(({ name, kind, required }) => [name, kind, required]),
    [["name", "string", true], ["count", "number", false], ["ratio", "number", false], ["on", "boolean", false], ["color", "enum", false], ["tags", "json", false], ["free", "json", false]],
  );
  assert.deepEqual(fieldsOf(schema)[4].options, ["red", 2]);
  assert.deepEqual(fieldsOf(undefined), []);
});

test("turns what was typed into the value the schema expects", () => {
  const [name, count, , on, color, tags] = fieldsOf(schema);
  assert.equal(parseFieldValue(name, "12"), "12");
  assert.equal(parseFieldValue(name, ""), undefined);
  assert.equal(parseFieldValue(count, "12"), 12);
  // Half-typed numbers stay as text, so typing is not interrupted and validation can point at them.
  assert.equal(parseFieldValue(count, "-"), "-");
  assert.equal(parseFieldValue(on, "false"), false);
  assert.equal(parseFieldValue(color, "1"), 2);
  assert.deepEqual(parseFieldValue(tags, '["a"]'), ["a"]);
  assert.equal(parseFieldValue(tags, '["a"'), '["a"');
});

test("finishes number fields before sending", () => {
  assert.deepEqual(coerceArgs(schema, { name: "1.50", count: "7", ratio: "1.50" }), { name: "1.50", count: 7, ratio: 1.5 });
  assert.deepEqual(coerceArgs(schema, { count: "x" }), { count: "x" });
});

import assert from "node:assert/strict";
import test from "node:test";
import { prepareReply } from "../src/lib/reply-markdown.ts";

test("charts written outside a ui fence are put in one", () => {
  const node = '{"_type":"Chart","title":"A"}';
  for (const text of [node, "```json\n" + node + "\n```", "```ui\n" + node + "\n```"]) assert.equal(prepareReply(text), "```ui\n" + node + "\n```");
});

test("a chart still being written stays open", () => {
  assert.equal(prepareReply('Here:\n```ui\n{"_type":'), 'Here:\n\n```ui\n{"_type":');
});

test("an image address alone on a line becomes an image, except inside code", () => {
  assert.equal(prepareReply("See\nhttps://example.com/a.png"), "See\n![](https://example.com/a.png)");
  assert.equal(prepareReply("```\nhttps://example.com/a.png\n```"), "```\nhttps://example.com/a.png\n```");
});

test("pipe rows without a separator line become a table", () => {
  assert.equal(prepareReply("| a | b | c |\n| 1 | 2 | 3 |"), "| a | b | c |\n| --- | --- | --- |\n| 1 | 2 | 3 |");
  assert.equal(prepareReply("| a | b |\n|---|---|\n| 1 | 2 |"), "| a | b |\n|---|---|\n| 1 | 2 |");
});

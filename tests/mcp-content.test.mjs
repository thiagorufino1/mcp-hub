import test from "node:test";
import assert from "node:assert/strict";
import { listAllPages, promptToText, resourceToText } from "../src/lib/mcp-content.ts";

test("turns a single user message into plain text", () => {
  const text = promptToText({ messages: [{ role: "user", content: { type: "text", text: "Review this." } }] });
  assert.equal(text, "Review this.");
});

test("labels the roles of a multi-message prompt and names non-text parts", () => {
  const text = promptToText({
    messages: [
      { role: "user", content: { type: "text", text: "Hi" } },
      { role: "assistant", content: { type: "image", data: "aaaa", mimeType: "image/png" } },
      { role: "user", content: { type: "resource", resource: { uri: "file:///a", text: "body" } } },
    ],
  });
  assert.equal(text, "[user]\nHi\n\n[assistant]\n(image/png not included)\n\n[user]\nbody");
});

test("quotes a text resource with its address", () => {
  const text = resourceToText({ contents: [{ uri: "file:///a.md", text: "# A" }] });
  assert.equal(text, "file:///a.md:\n\n# A");
});

test("does not paste binary content", () => {
  const text = resourceToText({ contents: [{ uri: "file:///a.bin", blob: "AAAA", mimeType: "application/zip" }] });
  assert.equal(text, "file:///a.bin:\n\n(application/zip not included)");
});

test("truncates very large content", () => {
  const text = resourceToText({ contents: [{ uri: "u:a", text: "x".repeat(50_000) }] });
  assert.ok(text.length < 21_000);
  assert.match(text, /truncated/);
});

test("follows pagination cursors and stops at a limit", async () => {
  const seen = [];
  const items = await listAllPages(async (cursor) => {
    seen.push(cursor);
    const page = Number(cursor ?? 0);
    return { items: [page], nextCursor: page < 2 ? String(page + 1) : undefined };
  });
  assert.deepEqual(items, [0, 1, 2]);
  assert.deepEqual(seen, [undefined, "1", "2"]);

  const endless = await listAllPages(async () => ({ items: [1], nextCursor: "again" }));
  assert.equal(endless.length, 10);
});

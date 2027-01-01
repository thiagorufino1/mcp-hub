import test from "node:test";
import assert from "node:assert/strict";
import { conversationText } from "../src/lib/conversation-text.ts";

const labels = { user: "You", assistant: "Assistant", tool: "Tool", args: "Arguments", result: "Result", attachment: "Attachment", chart: "Chart" };

test("the whole conversation is copied, with tool calls and attachment names", () => {
  const text = conversationText(
    [
      { role: "user", content: [{ type: "text", text: "add these" }], attachments: [{ name: "a.csv" }] },
      {
        role: "assistant",
        content: [
          { type: "tool-call", toolName: "mcp_x__sum", args: { a: 2 }, result: { text: "5", raw: { big: "x" } } },
          { type: "text", text: "It is 5." },
        ],
      },
      { role: "user", content: [{ type: "text", text: "thanks" }] },
    ],
    labels,
    (name) => (name === "mcp_x__sum" ? "everything · get-sum" : name),
  );
  assert.equal(
    text,
    'You:\nadd these\nAttachment: a.csv\n\nAssistant:\nTool: everything · get-sum\nArguments: {"a":2}\nResult: 5\nIt is 5.\n\nYou:\nthanks',
  );
});

test("charts are copied by name, not as their code", () => {
  const text = conversationText(
    [{ role: "assistant", content: [{ type: "text", text: '```ui\n{"_type":"Chart","title":"Sales"}\n```' }] }],
    { ...labels, chart: "Chart" },
    String,
  );
  assert.equal(text, "Assistant:\n[Chart: Sales]");
});

test("a call still waiting has no result line, and an empty conversation gives an empty text", () => {
  assert.equal(conversationText([], labels, String), "");
  assert.doesNotMatch(
    conversationText([{ role: "assistant", content: [{ type: "tool-call", toolName: "t", args: {} }] }], labels, String),
    /Result/,
  );
});

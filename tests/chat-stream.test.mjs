import test from "node:test";
import assert from "node:assert/strict";
import { parseStreamChunks } from "../src/lib/chat-stream.ts";

function deltas(chunks) {
  let buffer = "";
  const out = [];
  for (const chunk of chunks) {
    const { nextBuffer, events } = parseStreamChunks(buffer + chunk);
    buffer = nextBuffer;
    out.push(...events.map((event) => event.delta));
  }
  return out;
}

const sse = (d) => `data: {"type":"message_delta","id":"a","delta":"${d}"}`;

test("SSE events survive a split at any position", () => {
  for (const separator of ["\n\n", "\r\n\r\n"]) {
    const stream = `${sse("A")}${separator}${sse("B")}${separator}`;
    for (let cut = 1; cut < stream.length; cut += 1) {
      assert.deepEqual(deltas([stream.slice(0, cut), stream.slice(cut)]), ["A", "B"], `cut at ${cut}`);
    }
  }
});

test("NDJSON streams keep working", () => {
  assert.deepEqual(deltas(['{"delta":"A"}\n{"del', 'ta":"B"}\n']), ["A", "B"]);
});

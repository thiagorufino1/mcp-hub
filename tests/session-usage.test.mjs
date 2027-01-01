import assert from "node:assert/strict";
import test from "node:test";

import { diagnostics, filterRuns, recordRuns, summarizeRuns } from "../src/lib/session-usage.ts";

const step = (inputTokens, outputTokens) => ({ inputTokens, outputTokens, totalTokens: inputTokens + outputTokens });
const finished = (...steps) => ({ steps: Object.fromEntries(steps.map((s, i) => [i, s])), durationMs: 1000, finished: true });

test("adds both halves of a reply that stopped for approval", () => {
  const message = { "run-1": finished(step(100, 10)), "run-2": finished(step(200, 20)) };
  assert.deepEqual(summarizeRuns(message), {
    inputTokens: 300, outputTokens: 30, totalTokens: 330, calls: 2, durationMs: 2000, incomplete: false,
  });
});

test("adds every model call of one request", () => {
  const summary = summarizeRuns({ "run-1": finished(step(100, 10), step(150, 5)) });
  assert.equal(summary.totalTokens, 265);
  assert.equal(summary.calls, 2);
});

test("counts a request once however many times it is seen", () => {
  const first = recordRuns({}, { "run-1": finished(step(100, 10)) });
  assert.equal(recordRuns(first, { "run-1": finished(step(100, 10)) }), first);
});

test("updates a request as more of it arrives, and keeps the ones no longer on screen", () => {
  let runs = recordRuns({}, { old: finished(step(1, 1)) });
  runs = recordRuns(runs, { "run-1": {} });
  runs = recordRuns(runs, { "run-1": finished(step(100, 10)) });
  assert.equal(summarizeRuns(runs).totalTokens, 112);
});

test("marks an interrupted reply as incomplete and keeps what was reported", () => {
  const summary = summarizeRuns({ "run-1": { steps: { 0: step(100, 10) } } });
  assert.equal(summary.totalTokens, 110);
  assert.equal(summary.incomplete, true);
});

test("reports no figure, not zero, when the provider gives none", () => {
  const summary = summarizeRuns({ "run-1": { steps: { 0: {} }, finished: true } });
  assert.equal(summary.totalTokens, undefined);
  assert.equal(summary.inputTokens, undefined);
  assert.equal(summary.incomplete, true);
});

test("an empty session is a complete zero", () => {
  assert.deepEqual(summarizeRuns({}), {
    inputTokens: 0, outputTokens: 0, totalTokens: 0, calls: 0, durationMs: 0, incomplete: false,
  });
});

import { usageSeries } from "../src/lib/session-usage.ts";

test("the series has one point per request with reported usage, in time order", () => {
  const series = usageSeries({
    b: { at: 20, finished: true, steps: { 0: { inputTokens: 5, outputTokens: 1, totalTokens: 6 }, 1: { inputTokens: 7, outputTokens: 2, totalTokens: 9 } } },
    a: { at: 10, finished: true, steps: { 0: { inputTokens: 1, outputTokens: 1, totalTokens: 2 } } },
    none: { at: 30, finished: true, steps: { 0: {} } },
    pending: { at: 40 },
  });
  assert.deepEqual(series, [
    { at: 10, inputTokens: 1, outputTokens: 1, totalTokens: 2 },
    { at: 20, inputTokens: 12, outputTokens: 3, totalTokens: 15 },
  ]);
});

const call = (server, error) => ({ server, tool: "add", durationMs: 5, ...(error ? { error } : {}) });

test("narrows the session to one model or one MCP server", () => {
  const runs = {
    a: { ...finished(step(100, 10)), model: "GPT", calls: { t1: call("Math"), t2: call("Docs", "boom") } },
    b: { ...finished(step(200, 20)), model: "Claude" },
  };
  assert.equal(summarizeRuns(filterRuns(runs, { model: "Claude" })).totalTokens, 220);
  assert.deepEqual(Object.keys(filterRuns(runs, { server: "Docs" })), ["a"]);
  assert.deepEqual(Object.keys(filterRuns(runs, { server: "Docs" }).a.calls), ["t2"]);
  assert.equal(filterRuns(runs, {}), runs);
});

test("reports calls, failures, errors and the time to the first token", () => {
  const report = diagnostics({
    a: { ...finished(step(1, 1)), at: 2, model: "GPT", firstTokenMs: 300, calls: { t1: call("Math"), t2: call("Docs", "boom") } },
    b: { at: 1, model: "GPT", error: "invalid key" },
    c: { ...finished(step(1, 1)), at: 3, firstTokenMs: 500 },
  });
  assert.equal(report.calls, 2);
  assert.equal(report.failures, 1);
  assert.equal(report.firstTokenMs, 400);
  assert.deepEqual(report.errors.map((entry) => [entry.at, entry.message, entry.server]), [[2, "boom", "Docs"], [1, "invalid key", undefined]]);
});

test("has no time to first token when none was measured", () => {
  assert.equal(diagnostics({ a: finished(step(1, 1)) }).firstTokenMs, undefined);
});

// The chat only keeps the error on the reply until the next message is sent.
test("keeps an error after the reply stops reporting it", () => {
  const first = recordRuns({}, { a: { at: 1, error: "invalid key" } });
  assert.equal(recordRuns(first, { a: { at: 1 } }), first);
  assert.equal(recordRuns(first, { a: { at: 1, finished: true } }).a.error, "invalid key");
});

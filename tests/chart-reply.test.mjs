import test from "node:test";
import assert from "node:assert/strict";
import { CHART_INSTRUCTION, parseUiBlock, slices, splitUiBlocks, wantsChart } from "../src/lib/chart-reply.ts";

const user = (text) => ({ role: "user", parts: [{ type: "text", text }] });
const reply = (text) => ({ role: "assistant", parts: [{ type: "text", text }] });

test("the chart instruction is only sent when the conversation is about a chart", () => {
  for (const text of ["gere um gráfico de pizza", "Me mostra um grafico", "plot these values", "faça uma rosca", "bar chart please", "visualize as vendas"]) {
    assert.equal(wantsChart([user(text)]), true, text);
  }
  for (const text of ["Oi", "Quais ferramentas você tem?", "liste os arquivos"]) assert.equal(wantsChart([user(text)]), false, text);
  // A follow-up such as "now with March" has no keyword, but a chart is already on screen.
  assert.equal(wantsChart([user("x"), reply('```ui\n{"_type":"Chart"}\n```'), user("agora inclua março")]), true);
});

test("the instruction stays small and asks for no code", () => {
  assert.ok(CHART_INSTRUCTION.length < 700, String(CHART_INSTRUCTION.length));
  assert.match(CHART_INSTRUCTION, /pie/);
  assert.doesNotMatch(CHART_INSTRUCTION, /—/);
});

test("chart blocks are taken out of the reply, also while they are still arriving", () => {
  const text = 'Antes\n```ui\n{"_type":"Chart","variant":"pie"}\n```\nDepois';
  assert.deepEqual(splitUiBlocks(text).map((part) => part.type), ["markdown", "ui", "markdown"]);
  assert.deepEqual(splitUiBlocks('```ui\n{"_ty').map((part) => [part.type, part.open]), [["ui", true]]);
  // Models often tag it as json or not at all.
  assert.equal(splitUiBlocks('```json\n{"_type":"Chart"}\n```')[0].type, "ui");
  assert.equal(splitUiBlocks('Segue:\n\n{"_type":"Chart","data":[]}')[1].type, "ui");
  assert.equal(splitUiBlocks('```json\n{"name":"x"}\n```')[0].type, "markdown");
});

test("only a node that names a component is drawn", () => {
  assert.equal(parseUiBlock('{"_type":"Chart"}')?._type, "Chart");
  for (const text of ["", "{", "[1]", '{"a":1}', "null"]) assert.equal(parseUiBlock(text), null, text);
});

test("pie slices come from data or from the first series, without invalid values", () => {
  assert.deepEqual(slices({ data: [{ label: "A", value: 2 }, { label: "B", value: -1 }, { label: "C", value: "x" }] }), [{ label: "A", value: 2 }]);
  assert.deepEqual(slices({ series: [{ label: "s", data: [{ label: "A", value: 1 }] }] }), [{ label: "A", value: 1 }]);
});

test("asks for markdown tables only when the user talks about one", async () => {
  const { tableHint } = await import("../src/lib/chart-reply.ts");
  const user = (text) => [{ role: "user", parts: [{ type: "text", text }] }];
  assert.match(tableHint(user("Mostre uma tabela")), /Markdown/);
  assert.match(tableHint(user("Put it in a table")), /Markdown/);
  assert.equal(tableHint(user("Oi")), "");
});

const block = (title) => "```ui\n" + JSON.stringify({ _type: "Chart", variant: "bar", title, data: [{ label: "A", value: 1 }] }) + "\n```";

test("a chart is replaced by its name when its data is not wanted", async () => {
  const { withoutChartData } = await import("../src/lib/chart-reply.ts");
  const kpis = '```ui\n{"_type":"Row","children":[{"_type":"Fact","label":"MRR","value":"72k"},{"_type":"Fact","label":"CAC","value":"98"}]}\n```';
  assert.equal(withoutChartData(`Here:\n${block("Sales")}\nDone.`, "Chart"), "Here:\n[Chart: Sales]\nDone.");
  assert.equal(withoutChartData(kpis, "Chart"), "[Chart: MRR, CAC]");
  assert.equal(withoutChartData("```js\nlet a = 1;\n```", "Chart"), "```js\nlet a = 1;\n```");
});

test("only the last reply with charts is sent to the model with its data", async () => {
  const { trimOldCharts } = await import("../src/lib/chart-reply.ts");
  const say = (role, text) => ({ role, parts: [{ type: "text", text }] });
  const messages = [say("user", "a"), say("assistant", block("Old")), say("user", "b"), say("assistant", block("New")), say("user", "c"), say("assistant", "plain")];
  const sent = trimOldCharts(messages);
  assert.equal(sent[1].parts[0].text, "[Chart: Old]");
  assert.equal(sent[3], messages[3]);
  assert.equal(messages[1].parts[0].text, block("Old"));
});

test("KPI requests get the format, which includes cards", async () => {
  const { wantsChart, CHART_INSTRUCTION } = await import("../src/lib/chart-reply.ts");
  const user = (text) => [{ role: "user", parts: [{ type: "text", text }] }];
  for (const text of ["kpi", "card de MRR", "monte um dashboard", "mostre os indicadores"]) assert.equal(wantsChart(user(text)), true, text);
  assert.match(CHART_INSTRUCTION, /"Fact"/);
  assert.ok(CHART_INSTRUCTION.length < 900);
});

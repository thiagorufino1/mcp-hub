/**
 * Charts in replies. The model writes a small JSON block and assistant-ui's Generative UI draws it
 * (its standalone `renderGenerativeUI`). Unlike a `present` tool, this costs no tool definition, no
 * second call to the model, and works with models that cannot call tools.
 */
export const CHART_INSTRUCTION = [
  "To show a chart, write a code block tagged ui holding only JSON. Never write plotting code.",
  '```ui\n{"_type":"Chart","variant":"bar","title":"Sales","showAxis":true,"data":[{"label":"Jan","value":10}]}\n```',
  'variant: bar, line, area, pie or donut. For several series use "series":[{"label":"A","data":[{"label":"Jan","value":10}]}] and "showLegend":true.',
  "For KPIs or metric cards use one block like this, not charts:",
  '```ui\n{"_type":"Row","children":[{"_type":"Fact","label":"MRR","value":"72k","delta":"+5.7%","trend":"up","upIsGood":true}]}\n```',
].join("\n");

const CHART_WORDS = /gr[aá]fic|\bchart|\bplot|\bgraph|pizza|rosca|donut|\bpie\b|histogram|visualiz|diagrama de barras|\bkpis?\b|\bcards?\b|dashboard|painel|indicador|m[eé]trica|metrics?\b/i;
const BLOCK_MARK = /```ui\b|"_type"\s*:/;

type MessageLike = { role: string; parts?: unknown };

const textsOf = (message: MessageLike) =>
  (Array.isArray(message.parts) ? (message.parts as { type?: string; text?: string }[]) : []).flatMap((part) =>
    part.type === "text" && part.text ? [part.text] : [],
  );

export function wantsChart(messages: MessageLike[]) {
  return messages.some((message) => textsOf(message).some((text) => (message.role === "user" ? CHART_WORDS : BLOCK_MARK).test(text)));
}

export type UiSegment = { type: "markdown" | "ui"; value: string; open?: boolean };

export function parseUiBlock(text: string): (Record<string, unknown> & { _type: string }) | null {
  try {
    const node = JSON.parse(text) as Record<string, unknown>;
    return node && typeof node._type === "string" ? (node as Record<string, unknown> & { _type: string }) : null;
  } catch {
    return null;
  }
}

// The spaces after the word are only matched after a word, so a run of spaces cannot be split two ways.
const FENCE = /^```[ \t]*(?:([\w-]+)[ \t]*)?$/;

/** Splits a reply into markdown and chart blocks. A block still being written is reported as open. */
export function splitUiBlocks(content: string): UiSegment[] {
  const segments: UiSegment[] = [];
  let text: string[] = [];
  const flush = () => {
    const value = text.join("\n").trim();
    if (value) segments.push({ type: "markdown", value });
    text = [];
  };

  const lines = content.split("\n");
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index].trim();
    const fence = FENCE.exec(line);
    if (fence) {
      let end = index + 1;
      while (end < lines.length && lines[end].trim() !== "```") end += 1;
      const body = lines.slice(index + 1, end).join("\n");
      const open = end === lines.length;
      if (fence[1] === "ui" || ((fence[1] === "json" || !fence[1]) && parseUiBlock(body))) {
        flush();
        segments.push({ type: "ui", value: body, ...(open ? { open } : {}) });
      } else {
        text.push(...lines.slice(index, end + 1));
      }
      index = end;
    } else if (line.startsWith("{") && parseUiBlock(line)) {
      flush();
      segments.push({ type: "ui", value: line });
    } else {
      text.push(lines[index]);
    }
  }
  flush();
  return segments;
}

type Point = { label: string; value: number };

export function slices(props: { data?: unknown; series?: unknown }): Point[] {
  const first = Array.isArray(props.series) ? (props.series[0] as { data?: unknown } | undefined)?.data : undefined;
  const points = (first ?? props.data) as unknown;
  if (!Array.isArray(points)) return [];
  return points.flatMap((point: { label?: unknown; value?: unknown }) => {
    const value = Number(point?.value);
    return Number.isFinite(value) && value > 0 ? [{ label: String(point.label ?? ""), value }] : [];
  });
}

// Some models line columns up with spaces unless asked, and that does not render as a table.
const TABLE_WORDS = /\btabelas?\b|\btables?\b|planilha|spreadsheet/i;

export function tableHint(messages: MessageLike[]) {
  const asked = messages.some((message) => message.role === "user" && textsOf(message).some((text) => TABLE_WORDS.test(text)));
  return asked ? "Write tables as Markdown tables, with | separators." : "";
}

type Node = { title?: unknown; label?: unknown; children?: unknown };

function blockName(value: string) {
  const node = parseUiBlock(value) as Node | null;
  if (!node) return "";
  if (typeof node.title === "string") return node.title;
  const children = Array.isArray(node.children) ? (node.children as Node[]) : [];
  return children.flatMap((child) => (typeof child?.label === "string" ? [child.label] : [])).join(", ");
}

/** The text with each chart or card block reduced to its name, for the clipboard and for old turns. */
export function withoutChartData(content: string, label: string) {
  const segments = splitUiBlocks(content);
  if (!segments.some((segment) => segment.type === "ui")) return content;
  return segments
    .map((segment) => (segment.type === "ui" ? `[${[label, blockName(segment.value)].filter(Boolean).join(": ")}]` : segment.value))
    .join("\n");
}

/** Every request resends the conversation: only the last reply with charts keeps their data. */
export function trimOldCharts<Message extends MessageLike>(messages: Message[]): Message[] {
  const hasBlock = (message: Message) => message.role === "assistant" && textsOf(message).some((text) => splitUiBlocks(text).some((segment) => segment.type === "ui"));
  const last = messages.findLastIndex(hasBlock);
  return messages.map((message, index) => {
    if (index >= last || !hasBlock(message)) return message;
    const parts = (message.parts as { type?: string; text?: string }[]).map((part) =>
      part.type === "text" && part.text ? { ...part, text: withoutChartData(part.text, "Chart") } : part,
    );
    return { ...message, parts };
  });
}

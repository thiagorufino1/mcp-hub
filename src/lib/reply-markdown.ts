import { splitUiBlocks } from "./chart-reply.ts";
import { isImageUrl } from "./image-url.ts";

/** Puts what models write loosely into the markdown the renderer understands. */
export function prepareReply(content: string) {
  return splitUiBlocks(content)
    .map((segment) =>
      segment.type === "ui"
        ? "```ui\n" + segment.value + (segment.open ? "" : "\n```")
        : normalizeLoosePipeTables(withImages(segment.value)),
    )
    .join("\n\n");
}

/** An image address alone on its line is shown as the image it names, which still waits for a click. */
function withImages(content: string) {
  let inCode = false;
  return content
    .split("\n")
    .map((line) => {
      const trimmed = line.trim();
      if (trimmed.startsWith("```")) inCode = !inCode;
      return !inCode && isImageUrl(trimmed) ? `![](${trimmed})` : line;
    })
    .join("\n");
}

function normalizeLoosePipeTables(content: string) {
  const lines = content.split("\n");
  const normalized: string[] = [];
  let buffer: string[] = [];

  function flushBuffer() {
    if (buffer.length === 0) {
      return;
    }

    const tableLikeLines = buffer.filter((line) => line.includes("|"));
    const hasManyColumns = tableLikeLines.some((line) => line.split("|").filter(Boolean).length >= 3);
    const hasHeaderAndSeparator = buffer.some((line) => /^(\s*\|?.+\|.+\|?\s*)$/.test(line)) &&
      buffer.some((line) => /^\s*\|?(?:\s*:?-{3,}:?\s*\|)+\s*:?-{3,}:?\s*\|?\s*$/.test(line));

    if (hasManyColumns && !hasHeaderAndSeparator && buffer.length >= 2) {
      const header = buffer[0]?.trim();
      const separator = `|${header?.split("|").filter(Boolean).map(() => " --- ").join("|") }|`;
      normalized.push(header);
      normalized.push(separator);
      normalized.push(...buffer.slice(1));
    } else {
      normalized.push(...buffer);
    }

    buffer = [];
  }

  for (const line of lines) {
    // The table patterns are quadratic; a real table row is far shorter.
    if (line.includes("|") && line.length <= 2000) {
      buffer.push(line);
      continue;
    }

    flushBuffer();
    normalized.push(line);
  }

  flushBuffer();
  return normalized.join("\n");
}

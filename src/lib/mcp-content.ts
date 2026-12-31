const MAX_TEXT = 20_000;
const MAX_PAGES = 10;

type Content = {
  type?: string;
  text?: string;
  mimeType?: string;
  uri?: string;
  resource?: { uri: string; text?: string; blob?: unknown; mimeType?: string };
};

const omitted = (kind: string) => `(${kind} not included)`;

const clip = (text: string) =>
  text.length > MAX_TEXT ? `${text.slice(0, MAX_TEXT)}\n… (truncated, ${text.length} characters)` : text;

function partToText(part: Content): string {
  if (part.type === "text") return part.text ?? "";
  if (part.type === "resource") {
    return part.resource?.text ?? omitted(part.resource?.mimeType ?? "binary resource");
  }
  return part.uri ?? omitted(part.mimeType ?? part.type ?? "content");
}

export function promptToText(result: { messages: { role: string; content: unknown }[] }) {
  const labelled = result.messages.length > 1;
  return clip(
    result.messages
      .map(({ role, content }) => `${labelled ? `[${role}]\n` : ""}${partToText(content as Content)}`)
      .join("\n\n"),
  );
}

export function resourceToText(result: {
  contents: { uri: string; text?: unknown; blob?: unknown; mimeType?: string }[];
}) {
  return clip(
    result.contents
      .map((item) => {
        const body = typeof item.text === "string" ? item.text : omitted(item.mimeType ?? "binary content");
        return `${item.uri}:\n\n${body}`;
      })
      .join("\n\n"),
  );
}

/** Follows `nextCursor`, bounded so a server cannot keep the app listing forever. */
export async function listAllPages<T>(
  fetchPage: (cursor?: string) => Promise<{ items: T[]; nextCursor?: string }>,
) {
  const all: T[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const result = await fetchPage(cursor);
    all.push(...result.items);
    cursor = result.nextCursor;
    if (!cursor) break;
  }
  return all;
}



import { isDeepStrictEqual } from "node:util";

import { inspectMcpServer } from "./mcp-client.ts";
import { allServers, getServer, putServer } from "./store.ts";

export { McpServerSchema } from "./mcp-server-schema.ts";

const SNAPSHOT_TTL_MS = 12000;

/** The selected, enabled and reachable servers of a chat request, read from the backend's own store. */
export async function resolveLiveMcpServers(ids: string[]) {
  const wanted = allServers().filter((server) => server.enabled && ids.includes(server.id));

  const checked = await Promise.all(
    wanted.map(async (server) => {
      const fresh = Date.now() - Number(server.lastCheckedAt) <= SNAPSHOT_TTL_MS;
      if (server.connectionStatus === "connected" && server.tools.length > 0 && fresh) return server;
      const { server: inspected } = await inspectMcpServer(server, "check");
      const current = getServer(server.id);
      if (current === server) {
        putServer(inspected);
        return inspected;
      }
      // Stored again while it was checked, by the periodic check or by the person: what is stored now
      // decides. Turned off, removed or edited it has no connection, so it stays out of this request.
      return current?.enabled ? current : { ...server, connectionStatus: "error" as const };
    }),
  );

  return checked.filter((server) => server.connectionStatus === "connected");
}

export function extractToolResultText(result: unknown): string {
  if (!result || typeof result !== "object") return "Tool returned no structured content.";

  const candidate = result as {
    content?: Array<Record<string, unknown>>;
    structuredContent?: unknown;
    isError?: boolean;
  };

  const textParts = (Array.isArray(candidate.content) ? candidate.content : [])
    .map((item) => {
      if (typeof item.text === "string" && item.text.trim()) return item.text.trim();
      if ("content" in item && typeof item.content === "string" && item.content.trim()) return item.content.trim();
      return "";
    })
    .filter(Boolean);

  if (textParts.length > 0) return textParts.join("\n");
  if (candidate.structuredContent) return JSON.stringify(candidate.structuredContent, null, 2);
  return candidate.isError ? "Tool returned an error with no details." : "Tool executed.";
}

/**
 * With no text, the text is made from the structured content. And the MCP specification asks a server
 * that returns structured content to write the same JSON as text too. Either way it is already there.
 */
function alreadySaid(content: unknown, structured: unknown) {
  const texts = (Array.isArray(content) ? (content as Array<Record<string, unknown>>) : [])
    .map((item) => item.text ?? item.content)
    .filter((value): value is string => typeof value === "string" && value.trim() !== "");
  if (!texts.length) return true;
  return texts.some((value) => {
    try {
      return isDeepStrictEqual(JSON.parse(value), structured);
    } catch {
      return false;
    }
  });
}

export function buildToolConversationContent(result: unknown): string {
  const text = truncate(extractToolResultText(result), 100_000);
  if (!result || typeof result !== "object") return text;

  const candidate = result as { content?: Array<Record<string, unknown>>; structuredContent?: unknown };
  if (!candidate.structuredContent) return text;
  if (alreadySaid(candidate.content, candidate.structuredContent)) return text;

  const structuredText = JSON.stringify(candidate.structuredContent, null, 2);
  if (!structuredText || structuredText === "{}") return text;

  return [text, "", "Structured result:", truncate(structuredText, 100_000)].join("\n");
}

export function resultIndicatesError(result: unknown) {
  return Boolean(result && typeof result === "object" && "isError" in result && (result as { isError?: boolean }).isError);
}

export function truncate(value: string, limit: number) {
  if (value.length <= limit) return value;
  if (limit <= 3) return value.slice(0, limit);
  return `${value.slice(0, limit - 3)}...`;
}

export function extractErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : "LLM request failed.";
}


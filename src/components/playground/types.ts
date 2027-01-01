import type { McpDiscoveredTool, McpServerConfig } from "@/types/mcp";

export type ToolRef = { server: McpServerConfig; tool: McpDiscoveredTool };

export type ToolOutput = { text?: string; isError?: boolean; durationMs?: number; raw?: unknown };

export function formatJson(value: unknown) {
  if (typeof value === "string") {
    try {
      return JSON.stringify(JSON.parse(value), null, 2);
    } catch {
      return value;
    }
  }
  return JSON.stringify(value ?? null, null, 2);
}



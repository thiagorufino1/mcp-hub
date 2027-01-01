import type { McpServerConfig } from "@/types/mcp";

export type McpHealth = "off" | "ok" | "pending" | "error";

export function mcpHealth(servers: Pick<McpServerConfig, "enabled" | "connectionStatus">[]): McpHealth {
  const enabled = servers.filter((server) => server.enabled);
  if (enabled.length === 0) return "off";
  if (enabled.some((server) => server.connectionStatus === "error")) return "error";
  return enabled.every((server) => server.connectionStatus === "connected") ? "ok" : "pending";
}

export type ServerStatus = "disabled" | "testing" | "connected" | "error" | "untested";

/** Being enabled and being connected are different things, and "connected" needs a check behind it. */
export function serverStatus(
  server: { enabled: boolean; connectionStatus: string; lastCheckedAt?: string },
  testing: boolean,
): ServerStatus {
  if (!server.enabled) return "disabled";
  if (testing) return "testing";
  if (server.connectionStatus === "error") return "error";
  return server.connectionStatus === "connected" && server.lastCheckedAt ? "connected" : "untested";
}

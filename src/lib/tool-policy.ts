/** Rules shared by the browser and the chat route about which MCP tools may run. */

export type ToolPolicy = "ask" | "allow" | "block";
export type SavedToolPolicy = { policy: ToolPolicy; fingerprint: string };
export type ToolPolicies = Record<string, SavedToolPolicy>;

type ToolShape = { name: string; description?: string; inputSchema?: unknown };

export function policyKey(serverId: string, toolName: string) {
  return `${serverId}/${toolName}`;
}

/** Changes whenever the server changes what the tool says it does or accepts. */
export function toolFingerprint(tool: ToolShape) {
  return JSON.stringify([tool.name, tool.description ?? "", tool.inputSchema ?? null]);
}

export function resolvePolicy(saved: SavedToolPolicy | undefined, tool: ToolShape): ToolPolicy {
  if (!saved) return "ask";
  if (saved.policy === "allow" && saved.fingerprint !== toolFingerprint(tool)) return "ask";
  return saved.policy;
}

export function toolFunctionName(serverId: string, toolName: string) {
  const safe = (value: string) => value.replace(/[^a-zA-Z0-9_]/g, "_");
  return `mcp_${safe(serverId)}__${safe(toolName)}`.slice(0, 64);
}

type MessageLike = { role: string; parts?: unknown[] };

/**
 * The AI SDK signs approval requests but does not stop an approved call from being sent
 * again, so each approval id is accepted only once.
 */
export function claimApprovals(messages: MessageLike[], used: Set<string>) {
  const last = messages[messages.length - 1];
  if (!last || last.role !== "assistant") return true;

  const ids = (last.parts ?? []).flatMap((part) => {
    const item = part as { state?: string; approval?: { id?: string } };
    return item.state === "approval-responded" && item.approval?.id ? [item.approval.id] : [];
  });

  if (ids.some((id) => used.has(id))) return false;
  ids.forEach((id) => used.add(id));
  return true;
}

/** Rules shared by the browser and the chat route about which MCP tools may run. */

export type ToolPolicy = "ask" | "allow" | "block";
/** `disabled` turns the tool off without losing its approval rule. */
export type SavedToolPolicy = { policy: ToolPolicy; fingerprint: string; disabled?: boolean };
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

/** "block" is how a tool was turned off before there was a switch for it. */
export function isToolEnabled(saved: SavedToolPolicy | undefined) {
  return !saved?.disabled && saved?.policy !== "block";
}

export function withEnabled(saved: SavedToolPolicy | undefined, tool: ToolShape, enabled: boolean): SavedToolPolicy {
  return {
    policy: !saved || saved.policy === "block" ? "ask" : saved.policy,
    fingerprint: saved?.fingerprint ?? toolFingerprint(tool),
    disabled: !enabled,
  };
}

/** Applied before the model is told anything about the servers. */
export function withoutDisabledTools<Server extends { id: string; tools: { name: string }[] }>(
  servers: Server[],
  policies: ToolPolicies,
): Server[] {
  return servers.map((server) => ({
    ...server,
    tools: server.tools.filter((tool) => isToolEnabled(policies[policyKey(server.id, tool.name)])),
  }));
}

type NamedServer = { id: string; name: string };

const safe = (value: string) => value.normalize("NFD").replace(/\p{M}/gu, "").replace(/[^a-zA-Z0-9_]/g, "_");
/** FNV-1a: short, and the same in the browser and on the server. Not a security control. */
function hash(value: string) {
  let result = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) result = Math.imul(result ^ value.charCodeAt(index), 0x01000193);
  return (result >>> 0).toString(36).slice(0, 6);
}

const slug = (name: string) => safe(name).replace(/_+/g, "_").replace(/^_|_$/g, "").slice(0, 24) || "mcp";

/**
 * The name the model sees and may repeat to the user, so it carries the server's name. The browser
 * and the server build it from the same list of servers.
 */
export function toolFunctionName(server: NamedServer, toolName: string, servers: NamedServer[] = [server]) {
  let prefix = slug(server.name);
  // Two servers may have names that end up the same; providers require distinct function names.
  if (servers.some((other) => other.id !== server.id && slug(other.name).toLowerCase() === prefix.toLowerCase())) prefix += `_${hash(server.id)}`;
  if (/^[0-9]/.test(prefix)) prefix = `_${prefix}`;
  const name = `${prefix}__${safe(toolName)}`;
  // "a.b" and "a_b", or two long names, would otherwise become one function.
  return safe(toolName) === toolName && name.length <= 64 ? name : `${name.slice(0, 57)}_${hash(toolName)}`;
}

type ModelMessageLike = { role: string; content: unknown };
type ModelPart = { type?: string; toolName?: string; approvalId?: string; toolCallId?: string; approved?: boolean; reason?: string };

/**
 * The AI SDK signs approval requests but does not stop an approved call from being sent
 * again, so each approval id is accepted only once.
 *
 * Reads the converted messages, as the SDK does: the calls it is about to run are the
 * approvals of the last tool message that have no result yet. What the browser says
 * about the state of a part is not trusted.
 */
export function claimApprovals(
  messages: ModelMessageLike[],
  used: Set<string>,
  isCurrent: (approvalId: string, toolName: string) => boolean = () => true,
) {
  const last = messages[messages.length - 1];
  if (!last || last.role !== "tool") return true;

  const parts = (message: ModelMessageLike) => (Array.isArray(message.content) ? (message.content as ModelPart[]) : []);
  const calls = new Map<string, string>();
  const names = new Map<string, string>();
  for (const part of messages.flatMap(parts)) {
    if (part.type === "tool-call" && part.toolCallId && part.toolName) names.set(part.toolCallId, part.toolName);
    if (part.type === "tool-approval-request" && part.approvalId && part.toolCallId) calls.set(part.approvalId, part.toolCallId);
  }
  const finished = new Set(parts(last).flatMap((part) => (part.type === "tool-result" ? [part.toolCallId] : [])));

  const ids = parts(last).flatMap((part) =>
    part.type === "tool-approval-response" && part.approved && part.approvalId && !finished.has(calls.get(part.approvalId))
      ? [part.approvalId]
      : [],
  );

  if (new Set(ids).size !== ids.length || ids.some((id) => used.has(id))) return false;
  if (ids.some((id) => !isCurrent(id, names.get(calls.get(id)!) ?? ""))) return false;
  ids.forEach((id) => used.add(id));
  return true;
}

/** Only what the server declares. It sorts the list on screen and never approves anything. */
export function isReadOnlyTool(tool: { readOnly?: boolean; isDestructive?: boolean }) {
  return tool.readOnly === true && tool.isDestructive !== true;
}

/** The rule shared by every tool of a group, or "mixed". */
export function groupPolicy(serverId: string, tools: ToolShape[], policies: ToolPolicies): "ask" | "allow" | "mixed" {
  const rules = new Set(tools.map((tool) => (resolvePolicy(policies[policyKey(serverId, tool.name)], tool) === "allow" ? "allow" : "ask")));
  return rules.size > 1 ? "mixed" : rules.has("allow") ? "allow" : "ask";
}

/** What a function name says about itself, for a call whose server is off or gone. */
export function splitToolName(name: string) {
  const [server, ...tool] = name.split("__");
  return tool.length ? { server, tool: tool.join("__") } : { server: "MCP", tool: name };
}

/**
 * The calls the user approved with "always allow": the button answers with that as the reason. Only says
 * what was asked for; the permission is saved when the call itself has passed every check and runs.
 */
export function alwaysAllowedCalls(messages: ModelMessageLike[]) {
  const parts = messages.flatMap((message) => (Array.isArray(message.content) ? (message.content as ModelPart[]) : []));
  const always = new Set(parts.flatMap((part) => (part.type === "tool-approval-response" && part.approved && part.reason === "always" ? [part.approvalId] : [])));
  return new Set(parts.flatMap((part) => (part.type === "tool-approval-request" && part.toolCallId && always.has(part.approvalId) ? [part.toolCallId] : [])));
}

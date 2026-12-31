import type { McpServerConfig } from "@/types/mcp";

const MAX_SERVERS = 40;

export type McpImportResult = {
  servers: McpServerConfig[];
  /** Names of entries that could not be imported. */
  skipped: string[];
  /** Names of servers with `${...}` values, which are kept as written. */
  unexpanded: string[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function isStringMap(value: unknown): value is Record<string, string> {
  return isRecord(value) && Object.values(value).every((entry) => typeof entry === "string");
}

function isHttpUrl(value: string) {
  try {
    return ["http:", "https:"].includes(new URL(value).protocol);
  } catch {
    return false;
  }
}

function toServer(entry: unknown, name: string): McpServerConfig | null {
  if (!isRecord(entry)) return null;

  const { command, args = [], env = {}, headers = {}, url, type } = entry;
  if (!Array.isArray(args) || !args.every((arg) => typeof arg === "string")) return null;
  if (!isStringMap(env) || !isStringMap(headers)) return null;

  const base: McpServerConfig = {
    id: crypto.randomUUID(),
    name,
    // A stdio entry runs a command on this machine, so the user enables each one.
    enabled: false,
    authMode: "none",
    transport: "stdio",
    args: [],
    env: {},
    headers: {},
    tools: [],
    connectionStatus: "pending",
    approvalMode: "always",
    approvedToolNames: [],
  };

  if (typeof command === "string" && command.trim()) {
    return { ...base, command: command.trim(), args, env };
  }

  if (typeof url === "string" && isHttpUrl(url.trim())) {
    return { ...base, transport: type === "sse" ? "sse" : "streamable-http", url: url.trim(), headers };
  }

  return null;
}

export function parseMcpJson(text: string, existingNames: string[]): McpImportResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("The file is not valid JSON.");
  }

  const map = isRecord(parsed) ? (parsed.mcpServers ?? parsed.servers) : undefined;
  if (!isRecord(map) || Object.keys(map).length === 0) {
    throw new Error('No servers found. Expected an "mcpServers" object.');
  }
  if (existingNames.length + Object.keys(map).length > MAX_SERVERS) {
    throw new Error(`Up to ${MAX_SERVERS} MCP servers are supported.`);
  }

  const taken = new Set(existingNames);
  const result: McpImportResult = { servers: [], skipped: [], unexpanded: [] };

  for (const [key, entry] of Object.entries(map)) {
    let name = key;
    for (let copy = 2; taken.has(name); copy += 1) name = `${key} (${copy})`;

    const server = toServer(entry, name);
    if (!server) {
      result.skipped.push(key);
      continue;
    }

    taken.add(name);
    result.servers.push(server);
    if (JSON.stringify(entry).includes("${")) result.unexpanded.push(name);
  }

  return result;
}

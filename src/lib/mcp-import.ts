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
  };

  if (typeof command === "string" && command.trim()) {
    return { ...base, command: command.trim(), args, env };
  }

  if (typeof url === "string" && isHttpUrl(url.trim())) {
    return { ...base, transport: type === "sse" ? "sse" : "streamable-http", url: url.trim(), headers };
  }

  return null;
}

export type ImportErrorCode =
  | "syntax" | "noServers" | "tooMany" | "notObject" | "missingTarget" | "both"
  | "command" | "args" | "env" | "headers" | "url" | "type" | "typeConflict";

export type ImportError = { code: ImportErrorCode; field?: string; line?: number; column?: number };

export type ImportValidation =
  | { status: "empty" }
  | { status: "invalid"; errors: ImportError[] }
  | { status: "valid"; count: number; renamed: { from: string; to: string }[] };

/** The reference server of the Model Context Protocol project. */
export const MCP_EXAMPLE = `{
  "mcpServers": {
    "everything-http": {
      "type": "streamable-http",
      "url": "http://localhost:3001/mcp"
    }
  }
}`;

/** Where the text stops being JSON. Browsers word their own messages differently. */
function syntaxErrorAt(text: string) {
  let at = 0;
  const space = () => {
    while (" \t\r\n".includes(text[at] ?? "x")) at += 1;
  };
  const literal = (pattern: RegExp) => {
    pattern.lastIndex = at;
    const found = pattern.exec(text);
    if (found) at = pattern.lastIndex;
    return found !== null;
  };
  const string = () => literal(/"(?:[^"\\\u0000-\u001f]|\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4}))*"/y);
  const value = (depth: number): boolean => {
    if (depth > 100) return false;
    space();
    const open = text[at];
    if (open !== "{" && open !== "[") return string() || literal(/-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null/y);
    const close = open === "{" ? "}" : "]";
    at += 1;
    space();
    if (text[at] === close) return (at += 1) > 0;
    for (;;) {
      if (open === "{") {
        space();
        if (!string()) return false;
        space();
        if (text[at] !== ":") return false;
        at += 1;
      }
      if (!value(depth + 1)) return false;
      space();
      if (text[at] === close) return (at += 1) > 0;
      if (text[at] !== ",") return false;
      at += 1;
    }
  };
  if (value(0)) space();
  return at;
}

function position(text: string, index: number) {
  const before = text.slice(0, index).split("\n");
  return { line: before.length, column: before[before.length - 1].length + 1 };
}

/** The line of a key, looked up after the entry it belongs to. */
function keyPosition(text: string, keys: string[]) {
  let index = 0;
  for (const key of keys) {
    const found = text.indexOf(`${JSON.stringify(key)}`, index);
    if (found === -1) break;
    index = found;
  }
  return position(text, index);
}

function entryProblem(entry: unknown): { code: ImportErrorCode; key?: string } | null {
  if (!isRecord(entry)) return { code: "notObject" };
  const { command, args, env, headers, url, type } = entry;
  if (command !== undefined && url !== undefined) return { code: "both" };
  if (command === undefined && url === undefined) return { code: "missingTarget" };
  if (command !== undefined && (typeof command !== "string" || !command.trim())) return { code: "command", key: "command" };
  if (url !== undefined && (typeof url !== "string" || !isHttpUrl(url.trim()))) return { code: "url", key: "url" };
  if (args !== undefined && (!Array.isArray(args) || !args.every((arg) => typeof arg === "string"))) return { code: "args", key: "args" };
  if (env !== undefined && !isStringMap(env)) return { code: "env", key: "env" };
  if (headers !== undefined && !isStringMap(headers)) return { code: "headers", key: "headers" };
  if (type !== undefined) {
    if (!["stdio", "sse", "streamable-http", "http"].includes(type as string)) return { code: "type", key: "type" };
    if ((type === "stdio") !== (command !== undefined)) return { code: "typeConflict", key: "type" };
  }
  return null;
}

/** The same check runs while typing and again on the server before anything is imported. */
export function validateMcpJson(text: string, existingNames: string[]): ImportValidation {
  if (!text.trim()) return { status: "empty" };
  const invalid = (...errors: ImportError[]): ImportValidation => ({ status: "invalid", errors });

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return invalid({ code: "syntax", ...position(text, syntaxErrorAt(text)) });
  }

  const root = isRecord(parsed) && parsed.mcpServers === undefined ? "servers" : "mcpServers";
  const map = isRecord(parsed) ? parsed[root] : undefined;
  if (!isRecord(map) || Object.keys(map).length === 0) return invalid({ code: "noServers", field: root });
  if (existingNames.length + Object.keys(map).length > MAX_SERVERS) return invalid({ code: "tooMany", field: root });

  const errors: ImportError[] = [];
  for (const [name, entry] of Object.entries(map)) {
    const problem = entryProblem(entry);
    if (!problem) continue;
    const keys = [root, name, ...(problem.key ? [problem.key] : [])];
    errors.push({ code: problem.code, field: keys.join("."), ...keyPosition(text, keys) });
  }
  if (errors.length > 0) return invalid(...errors);

  const { servers } = parseMcpJson(text, existingNames);
  const renamed = Object.keys(map).flatMap((from, index) =>
    servers[index].name === from ? [] : [{ from, to: servers[index].name }],
  );
  return { status: "valid", count: servers.length, renamed };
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

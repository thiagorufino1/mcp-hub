import type { Transport } from "@modelcontextprotocol/sdk/shared/transport.js";

export type McpLogEntry = {
  id: number;
  time: number;
  method: string;
  durationMs?: number;
  request?: unknown;
  response?: unknown;
  error?: string;
};

const MAX_ENTRIES = 200;
const MAX_ROUTINE_ENTRIES = 40;
const MAX_TEXT = 4000;
/** Sent by every health check, so they get their own, smaller limit. */
export const ROUTINE_METHODS = new Set([
  "initialize",
  "notifications/initialized",
  "tools/list",
  "prompts/list",
  "resources/list",
  "ping",
]);
const SECRET_KEY = /authorization|token|secret|password|passwd|api[-_]?key|cookie|credential/i;

/** Kept on globalThis so every API route sees the same memory, which never reaches disk. */
type LogStore = { entries: Map<string, McpLogEntry[]>; nextId: number };
const store = globalThis as typeof globalThis & { mcpLog?: LogStore };
const log: LogStore = (store.mcpLog ??= { entries: new Map(), nextId: 1 });

function mask(value: unknown, secrets: string[], key = ""): unknown {
  if (typeof value === "string" || typeof value === "number") {
    if (SECRET_KEY.test(key)) return "***";
    if (typeof value !== "string") return value;
    const text = secrets.reduce((current, secret) => current.replaceAll(secret, "***"), value);
    return text.length > MAX_TEXT ? `${text.slice(0, MAX_TEXT)}… (${text.length} chars)` : text;
  }
  if (Array.isArray(value)) return value.map((item) => mask(item, secrets, key));
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([name, item]) => [name, mask(item, secrets, name)]),
    );
  }
  return value;
}

/** Short values would mask unrelated text. */
const usable = (secrets: string[]) => secrets.filter((secret) => secret.length >= 6);

function append(serverId: string, entry: Omit<McpLogEntry, "id" | "time">) {
  const list = log.entries.get(serverId) ?? [];
  const stored = { ...entry, id: log.nextId++, time: Date.now() };
  list.push(stored);
  const routine = ROUTINE_METHODS.has(stored.method);
  const limit = routine ? MAX_ROUTINE_ENTRIES : MAX_ENTRIES;
  const sameKind = list.filter((item) => ROUTINE_METHODS.has(item.method) === routine);
  if (sameKind.length > limit) list.splice(list.indexOf(sameKind[0]), 1);
  log.entries.set(serverId, list);
  return stored;
}

const describe = (error: unknown, secrets: string[]) =>
  String(mask(error instanceof Error ? error.message : String(error), usable(secrets)));

export function recordMcpFailure(serverId: string, method: string, error: unknown, secrets: string[] = []) {
  append(serverId, { method, error: describe(error, secrets) });
}

export function readMcpLog(serverId: string): McpLogEntry[] {
  return [...(log.entries.get(serverId) ?? [])];
}

export function clearMcpLog(serverId: string) {
  log.entries.delete(serverId);
}

type Message = {
  id?: string | number;
  method?: string;
  error?: { message?: string };
  result?: { isError?: boolean };
};

/** Records the JSON-RPC traffic of a transport. Call before connecting the client. */
export function tapTransport<T extends Transport>(transport: T, serverId: string, secrets: string[] = []): T {
  const hidden = usable(secrets);
  const pending = new Map<string | number, McpLogEntry>();

  function received(message: Message) {
    const entry = message.method === undefined && message.id !== undefined ? pending.get(message.id) : undefined;
    if (!entry) {
      append(serverId, { method: message.method ?? "response", response: mask(message, hidden) });
      return;
    }

    pending.delete(message.id as string | number);
    entry.response = mask(message, hidden);
    entry.durationMs = Date.now() - entry.time;
    if (message.error) entry.error = describe(message.error.message ?? "Error", hidden);
    else if (message.result?.isError) entry.error = "The tool reported an error.";
  }

  const send = transport.send.bind(transport);
  transport.send = async (message, options) => {
    const outgoing = message as Message;
    let entry: McpLogEntry | undefined;
    // Replies to server requests carry no method.
    if (outgoing.method) {
      entry = append(serverId, { method: outgoing.method, request: mask(outgoing, hidden) });
      if (outgoing.id !== undefined) pending.set(outgoing.id, entry);
    }
    try {
      await send(message, options);
    } catch (error) {
      if (entry) entry.error = describe(error, hidden);
      throw error;
    }
  };

  // The client assigns onmessage while connecting, so the handler is wrapped as it arrives.
  let handler: Transport["onmessage"];
  const wrap = (next: Transport["onmessage"]): Transport["onmessage"] =>
    next &&
    ((message, extra) => {
      received(message as Message);
      next(message, extra);
    });
  handler = wrap(transport.onmessage);
  Object.defineProperty(transport, "onmessage", {
    configurable: true,
    get: () => handler,
    set: (next: Transport["onmessage"]) => {
      handler = wrap(next);
    },
  });

  return transport;
}

import type { Transport } from "@modelcontextprotocol/sdk/shared/transport.js";

export type McpLogSource = "check" | "test" | "chat" | "inspector";

export type McpLogEntry = {
  id: number;
  time: number;
  method: string;
  /** Who asked: a periodic check, a test by hand, the chat or the inspector. */
  source: McpLogSource;
  durationMs?: number;
  request?: unknown;
  response?: unknown;
  error?: string;
};

const MAX_ENTRIES = 200;
const MAX_ROUTINE_ENTRIES = 40;
const MAX_TEXT = 4000;
const MAX_MESSAGE = 100_000;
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
  // Periodic checks repeat all the time, so they get their own, smaller limit.
  const routine = stored.source === "check";
  const limit = routine ? MAX_ROUTINE_ENTRIES : MAX_ENTRIES;
  const sameKind = list.filter((item) => (item.source === "check") === routine);
  if (sameKind.length > limit) list.splice(list.indexOf(sameKind[0]), 1);
  log.entries.set(serverId, list);
  return stored;
}

const describe = (error: unknown, secrets: string[]) =>
  String(mask(error instanceof Error ? error.message : String(error), usable(secrets)));

export function recordMcpFailure(serverId: string, method: string, error: unknown, secrets: string[] = [], source: McpLogSource = "test") {
  append(serverId, { method, source, error: describe(error, secrets) });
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
export function tapTransport<T extends Transport>(
  transport: T,
  serverId: string,
  secrets: string[] = [],
  source: McpLogSource = "test",
): T {
  const hidden = usable(secrets);
  const pending = new Map<string | number, McpLogEntry>();

  /** The server picks the method names and ids. */
  const short = <T>(value: T) => (typeof value === "string" ? (value.slice(0, 200) as T) : value);

  /** A message with many long fields is replaced, so the log cannot fill the memory. */
  const kept = (message: Message) => {
    const masked = mask(message, hidden);
    const size = JSON.stringify(masked)?.length ?? 0;
    return size > MAX_MESSAGE ? { method: short(message.method), id: short(message.id), truncated: `${size} chars` } : masked;
  };

  function received(message: Message) {
    const entry = message.method === undefined && message.id !== undefined ? pending.get(message.id) : undefined;
    if (!entry) {
      append(serverId, { method: short(message.method) ?? "response", source, response: kept(message) });
      return;
    }

    pending.delete(message.id as string | number);
    entry.response = kept(message);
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
      entry = append(serverId, { method: short(outgoing.method), source, request: kept(outgoing) });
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

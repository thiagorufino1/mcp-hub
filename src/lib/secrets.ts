/** What the browser is allowed to see of a configuration, and how an edit gets its secrets back. */
import type { LLMConfig } from "@/types/llm-config";
import type { McpServerConfig } from "@/types/mcp";

export const MASK = "••••••••";

const MODEL_SECRETS = ["apiKey", "secretKey", "accessKeyId", "sessionToken"] as const;
/** Where the key of a model is sent. A stored key follows only its own destination. */
const MODEL_DESTINATION = ["provider", "endpoint", "baseUrl", "region"] as const;

const kept = (value: unknown) => value === MASK || value === "" || value === undefined;

export function redactModelConfig(config: LLMConfig): LLMConfig {
  const copy = { ...config } as Record<string, string>;
  for (const field of MODEL_SECRETS) if (copy[field]) copy[field] = MASK;
  return copy as unknown as LLMConfig;
}

export function mergeModelConfig(next: LLMConfig, previous?: LLMConfig): LLMConfig {
  const copy = { ...next } as Record<string, string>;
  const before = (previous ?? {}) as Record<string, string>;
  const moved = MODEL_DESTINATION.some((field) => (copy[field] ?? "") !== (before[field] ?? ""));
  for (const field of MODEL_SECRETS) {
    if (!(field in copy) || !kept(copy[field])) continue;
    if (!before[field]) throw new Error("Enter the key of this model.");
    if (moved) throw new Error("The destination changed, so enter the key again.");
    copy[field] = before[field];
  }
  return copy as unknown as LLMConfig;
}

const maskValues = (values: Record<string, string> | undefined) =>
  Object.fromEntries(Object.entries(values ?? {}).map(([key, value]) => [key, value ? MASK : ""]));

export function redactServer(server: McpServerConfig): McpServerConfig {
  const { oauth } = server;
  const { url, command, args } = hideTarget(server);
  return {
    ...server,
    ...(url === undefined ? {} : { url }),
    ...(command === undefined ? {} : { command }),
    args,
    env: maskValues(server.env),
    headers: maskValues(server.headers),
    oauth: oauth && {
      clientId: oauth.clientId,
      clientName: oauth.clientName,
      scope: oauth.scope,
      expiresAt: oauth.expiresAt,
      accessToken: oauth.accessToken ? MASK : undefined,
    },
  };
}

const SENSITIVE = "(?:token|key|secret|passw(?:or)?d|pwd|auth|credential|signature|sig)";
const SENSITIVE_NAME = new RegExp(SENSITIVE, "i");
const SECRET_FLAG = new RegExp(`^--?[\\w-]*${SENSITIVE}[\\w-]*$`, "i");
const ASSIGNED = new RegExp(`^([\\w./-]*${SENSITIVE}[\\w./-]*=)(.+)$`, "i");
const HEADER = /^((?:authorization|proxy-authorization|cookie|[\w-]*(?:api-?key|token|secret)[\w-]*)\s*:\s*|bearer\s+|basic\s+)(.+)$/i;
const HOLE = "__HIDDEN__";
/** Longer than any real argument; it is hidden whole instead of being searched by the patterns. */
const MAX_SCANNED = 4000;
/** A name before an address: url=postgres://user:password@host. */
const NAMED_URL = /^([\w.-]{1,80}=)([a-z][\w+.-]{0,30}:\/\/.*)$/i;
/** The word before a credential split over several arguments. */
const SCHEME_WORD = /^(?:(?:proxy-)?authorization:)?(?:bearer|basic)$|^(?:proxy-)?authorization:$/i;
/** Token prefixes of common services, or a long run of letters and digits. */
const TOKEN_LIKE = /^(?:gh[pousr]_|github_pat_|glpat-|sk-|xox[a-z]-)|^(?=.*\d)(?=.*[a-z])[\w-]{24,}$/i;

const decoded = (value: string) => {
  try {
    return decodeURIComponent(value);
  } catch {
    // A bare % is not an escape.
    return value;
  }
};

/** Hides a password or a key written into an address. `found` collects what was hidden. */
function hideInUrl(value: string, found: string[]) {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return value;
  }
  let hidden = false;
  if (url.password) {
    found.push(decoded(url.password));
    url.password = HOLE;
    hidden = true;
  } else if (TOKEN_LIKE.test(url.username)) {
    found.push(decoded(url.username));
    url.username = HOLE;
    hidden = true;
  }
  for (const [name, item] of [...url.searchParams]) {
    // Also long opaque values, whatever the parameter is called.
    if (!item || !(SENSITIVE_NAME.test(name) || /^[\w-]{24,}$/.test(item))) continue;
    found.push(item);
    url.searchParams.set(name, HOLE);
    hidden = true;
  }
  return hidden ? url.toString().replaceAll(HOLE, MASK) : value;
}

function hideInArgs(args: string[], found: string[]) {
  return args.map((arg, index) => {
    if (arg.length > MAX_SCANNED) {
      found.push(arg);
      return MASK;
    }
    const before = args[index - 1] ?? "";
    // "Authorization:" "Bearer" "abc": the word in the middle is not the secret.
    if (SCHEME_WORD.test(before) && !SCHEME_WORD.test(arg) && !arg.startsWith("-")) {
      found.push(arg);
      return MASK;
    }
    if (before.length <= MAX_SCANNED && SECRET_FLAG.test(before) && !arg.startsWith("-")) {
      found.push(arg);
      return MASK;
    }
    const named = NAMED_URL.exec(arg);
    if (named && !SENSITIVE_NAME.test(named[1])) return `${named[1]}${hideInUrl(named[2], found)}`;
    const written = ASSIGNED.exec(arg) ?? HEADER.exec(arg);
    if (written) {
      found.push(written[2]);
      return `${written[1]}${MASK}`;
    }
    return arg.includes("://") ? hideInUrl(arg, found) : arg;
  });
}

/** The address, command and arguments as they may be shown, and the secrets left out of them. */
function hideTarget(server: McpServerConfig) {
  const found: string[] = [];
  // A command may carry its arguments in the same field.
  const words = server.command === undefined ? undefined : server.command.split(/(\s+)/);
  const command = words && hideInArgs(words.filter((_, index) => index % 2 === 0), found);
  return {
    url: server.url === undefined ? undefined : hideInUrl(server.url, found),
    command: command && words!.map((word, index) => (index % 2 === 0 ? command[index / 2] : word)).join(""),
    args: hideInArgs(server.args ?? [], found),
    found,
  };
}

/** For the MCP log, which must not show them either. */
export const secretsInTarget = (server: McpServerConfig) => hideTarget(server).found;

/** What the browser sends back unchanged gets the real values; a masked value never moves elsewhere. */
function restoreTarget(next: McpServerConfig, previous?: McpServerConfig): McpServerConfig {
  if (!JSON.stringify([next.url, next.command, next.args]).includes(MASK)) return next;
  if (previous) {
    const shown = hideTarget(previous);
    if (next.transport === previous.transport && serverTarget({ ...next }) === serverTarget({ ...previous, ...shown })) {
      return { ...next, url: previous.url, command: previous.command, args: previous.args };
    }
  }
  throw new Error("The connection changed, so enter the hidden values again.");
}

/** Changes when the server would hand its secrets to another program or address. */
export function serverTarget(server: McpServerConfig) {
  return server.transport === "stdio"
    ? JSON.stringify([server.transport, server.command, server.args])
    : JSON.stringify([server.transport, server.url]);
}

const sorted = (values: Record<string, string> | undefined) => Object.entries(values ?? {}).sort(([a], [b]) => a.localeCompare(b));

/** Everything that decides what runs and what it is given. A variable such as NODE_OPTIONS changes what runs. */
export function serverIdentity(server: McpServerConfig) {
  return JSON.stringify([serverTarget(server), sorted(server.env), sorted(server.headers)]);
}

/** The address, what it is given and whose sign-in it uses. A renewed token is still the same sign-in. */
export function connectionIdentity(server: McpServerConfig) {
  const oauth = server.authMode === "oauth" ? server.oauth : undefined;
  return JSON.stringify([
    serverIdentity(server),
    server.authMode ?? "none",
    oauth?.clientId ?? "",
    oauth?.scope ?? "",
    oauth?.grantedAt ?? 0,
    Boolean(oauth?.accessToken),
  ]);
}

function restore(next: Record<string, string>, before: Record<string, string>, sameTarget: boolean) {
  return Object.fromEntries(
    Object.entries(next).map(([key, value]) => {
      if (value !== MASK) return [key, value];
      if (!sameTarget || !(key in before)) throw new Error(`The connection changed, so enter "${key}" again.`);
      return [key, before[key]];
    }),
  );
}

export function mergeServerSecrets(form: McpServerConfig, previous?: McpServerConfig): McpServerConfig {
  const next = restoreTarget(form, previous);
  const same = Boolean(previous) && serverTarget(next) === serverTarget(previous!);
  // A token was issued for one address, client and scope; with another it is not sent any more.
  const sameGrant =
    same &&
    (next.oauth?.scope ?? "") === (previous?.oauth?.scope ?? "") &&
    (!next.oauth?.clientId || !previous?.oauth?.clientId || next.oauth.clientId === previous.oauth.clientId);
  const oauth = next.authMode === "oauth" && next.oauth
    ? {
        // The browser only edits these three.
        ...(sameGrant ? previous?.oauth : undefined),
        clientId: next.oauth.clientId || (same ? previous?.oauth?.clientId : undefined),
        clientName: next.oauth.clientName,
        scope: next.oauth.scope,
      }
    : undefined;
  return {
    ...next,
    env: restore(next.env ?? {}, previous?.env ?? {}, same),
    headers: restore(next.headers ?? {}, previous?.headers ?? {}, same),
    oauth,
  };
}

import { setTimeout as delay } from "node:timers/promises";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { SSEClientTransport } from "@modelcontextprotocol/sdk/client/sse.js";
import {
  getDefaultEnvironment,
  StdioClientTransport,
} from "@modelcontextprotocol/sdk/client/stdio.js";
import { UnauthorizedError } from "@modelcontextprotocol/sdk/client/auth.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

import { listAllPages, promptToText, resourceToText } from "./mcp-content.ts";
import { createMcpFetch } from "./mcp-fetch.ts";
import { recordMcpFailure, tapTransport, type McpLogSource } from "./mcp-log.ts";
import { isOAuthTokenExpired, refreshMcpOAuthToken } from "./mcp-oauth.ts";
import { connectionIdentity, secretsInTarget } from "./secrets.ts";
import { getServer, toolDecision } from "./store.ts";
import type {
  McpDiscoveredTool,
  McpInspectResponse,
  McpOAuthConfig,
  McpServerConfig,
} from "@/types/mcp";

/** A first `npx` or `uvx` run downloads the server before it can answer. */
const STDIO_CONNECT_TIMEOUT_MS = 180_000;
const STDERR_KEPT = 1500;

function parseCommand(command: string, args: string[]) {
  const trimmed = command.trim();
  if (!trimmed) {
    return { args, command: "" };
  }

  if (args.length > 0 || !trimmed.includes(" ")) {
    return { args, command: trimmed };
  }

  const [parsedCommand, ...parsedArgs] = trimmed.split(/\s+/);
  return { args: parsedArgs, command: parsedCommand };
}

function buildHeaders(server: McpServerConfig) {
  const headers = { ...(server.headers ?? {}) };
  const accessToken = server.oauth?.accessToken?.trim();

  if (server.authMode === "oauth" && accessToken) {
    headers.Authorization = `${server.oauth?.tokenType?.trim() || "Bearer"} ${accessToken}`;
  }

  return Object.keys(headers).length > 0 ? headers : undefined;
}

/** Headers, a token or a key in the address: none of them may cross a network in clear text. */
function carriesCredentials(server: McpServerConfig) {
  return Boolean(buildHeaders(server)) || secretsInTarget({ ...server, command: undefined, args: [] }).length > 0;
}

export function isAuthFailure(error: unknown) {
  if (!(error instanceof Error)) {
    return false;
  }

  const message = error.message.toLowerCase();
  return (
    message.includes("401") ||
    message.includes("unauthorized") ||
    message.includes("invalid_token") ||
    message.includes("invalid_grant") ||
    message.includes("token expired") ||
    message.includes("expired token")
  );
}

/** The transport itself was refused, so the server did not run what was sent. */
const rejectedByTransport = (error: unknown) => error instanceof UnauthorizedError || (error as { code?: unknown })?.code === 401;

/** Every value of a server that must not be shown. */
export function secretsOf(server: McpServerConfig) {
  return [
    ...Object.values(server.env ?? {}),
    ...Object.values(server.headers ?? {}),
    server.oauth?.accessToken,
    server.oauth?.refreshToken,
    server.oauth?.clientSecret,
    ...secretsInTarget(server),
  ].filter((value): value is string => Boolean(value));
}

/** A server may repeat in an error the credential it was given. */
export function hideSecrets(error: unknown, server: McpServerConfig) {
  if (error instanceof Error) {
    // Short values would hide unrelated text.
    error.message = secretsOf(server).filter((secret) => secret.length >= 6).reduce((text, secret) => text.replaceAll(secret, "***"), error.message);
  }
  return error;
}

const renewing = new Map<string, Promise<McpOAuthConfig | undefined>>();

/**
 * One renewal at a time for a server, stored as soon as it answers: a rotating refresh token works
 * once, whatever happens to the request that spent it. A refused renewal is not the end: the old
 * token is tried, and its refusal asks for a new sign-in.
 */
export async function renewOAuth(server: McpServerConfig): Promise<McpOAuthConfig | undefined> {
  const oauth = server.oauth!;
  const latest = latestOAuth(server);
  // Renewed by someone else since this copy was read: that token is the live one.
  if (latest && latest.refreshToken !== oauth.refreshToken) return latest;

  const key = `${server.id}\n${oauth.refreshToken}`;
  let running = renewing.get(key);
  if (!running) {
    running = refreshMcpOAuthToken(oauth, server.url ?? "")
      .then((next) => {
        const current = getServer(server.id);
        if (next && current?.oauth && current.oauth.refreshToken === oauth.refreshToken) current.oauth = next;
        return next ?? undefined;
      })
      .catch(() => undefined)
      .finally(() => renewing.delete(key));
    renewing.set(key, running);
  }
  return running;
}

/** What is stored for the same sign-in, if anything. */
function latestOAuth(server: McpServerConfig) {
  const stored = getServer(server.id)?.oauth;
  return stored && stored.grantedAt === server.oauth?.grantedAt && stored.clientId === server.oauth?.clientId ? stored : undefined;
}

async function resolveOAuthConfig(server: McpServerConfig) {
  if (server.authMode !== "oauth" || !server.oauth) {
    return server.oauth;
  }

  if (!isOAuthTokenExpired(server.oauth)) {
    return server.oauth;
  }

  return (await renewOAuth(server)) ?? server.oauth;
}

async function maybeRefreshOAuth(server: McpServerConfig, force = false) {
  if (server.authMode !== "oauth" || !server.oauth) {
    return server;
  }

  const refreshed = force
    ? await renewOAuth(server)
    : await resolveOAuthConfig(server);
  if (!refreshed) {
    return server;
  }

  return {
    ...server,
    oauth: refreshed,
  };
}

async function buildTransport(server: McpServerConfig) {
  const oauth = await resolveOAuthConfig(server);
  const resolvedServer = oauth ? { ...server, oauth } : server;

  switch (server.transport) {
    case "stdio": {
      const parsed = parseCommand(server.command ?? "", server.args);
      return {
        server: resolvedServer,
        transport: new StdioClientTransport({
        args: parsed.args,
        command: parsed.command,
        env: {
          ...getDefaultEnvironment(),
          ...server.env,
        },
        // Read below: a full pipe would stall the server.
        stderr: "pipe",
        }),
      };
    }
    case "sse":
      return {
        server: resolvedServer,
        transport: new SSEClientTransport(new URL(server.url ?? ""), {
        fetch: createMcpFetch({ hasCredentials: carriesCredentials(resolvedServer) }),
        requestInit: {
          headers: buildHeaders(resolvedServer),
        },
        }),
      };
    default:
      return {
        server: resolvedServer,
        transport: new StreamableHTTPClientTransport(new URL(server.url ?? ""), {
        fetch: createMcpFetch({ hasCredentials: carriesCredentials(resolvedServer) }),
        requestInit: {
          headers: buildHeaders(resolvedServer),
        },
        }),
      };
  }
}

export async function createConnectedClient(server: McpServerConfig, source: McpLogSource) {
  const client = new Client(
    {
      name: "mcp-hub-ui",
      version: process.env.NEXT_PUBLIC_APP_VERSION ?? "1.0.0",
    },
    {
      capabilities: {},
    },
  );
  const connection = await buildTransport(server);
  const transport = connection.transport;
  const resolvedServer = connection.server;
  const secrets = secretsOf(resolvedServer);
  // The client tells the transport which version was agreed; this is the only place to read it.
  let protocolVersion: string | undefined;
  const negotiated = transport as { setProtocolVersion?: (version: string) => void };
  const setProtocolVersion = negotiated.setProtocolVersion?.bind(transport);
  negotiated.setProtocolVersion = (version) => {
    protocolVersion = version;
    setProtocolVersion?.(version);
  };
  // The last lines a STDIO server wrote are usually why it did not start.
  let stderr = "";
  (transport as { stderr?: NodeJS.ReadableStream | null }).stderr?.on("data", (chunk: Buffer) => {
    stderr = (stderr + chunk.toString()).slice(-STDERR_KEPT);
  });
  try {
    await client.connect(
      tapTransport(transport, resolvedServer.id, secrets, source),
      resolvedServer.transport === "stdio" ? { timeout: STDIO_CONNECT_TIMEOUT_MS } : undefined,
    );
  } catch (error) {
    const said = secrets.reduce((text, secret) => text.replaceAll(secret, "***"), stderr.trim());
    if (said && error instanceof Error) error.message = `${error.message}\n${said}`;
    recordMcpFailure(resolvedServer.id, "connect", error, secrets, source);
    // A STDIO server that never finished connecting would otherwise stay running.
    await transport.close().catch(() => undefined);
    throw hideSecrets(error, resolvedServer);
  }

  return {
    client,
    server: resolvedServer,
    protocolVersion,
    async close() {
      // Closing only drops the connection: an HTTP server keeps the session until it is told.
      const session = transport as { terminateSession?: () => Promise<void> };
      if (session.terminateSession) {
        await Promise.race([session.terminateSession().catch(() => undefined), delay(2000, undefined, { ref: false })]);
      }
      await transport.close().catch(() => undefined);
    },
  };
}

async function withOAuthRetry<T>(
  server: McpServerConfig,
  action: (resolvedServer: McpServerConfig) => Promise<T>,
  mayRetry: (error: unknown) => boolean = () => true,
): Promise<{ result: T; server: McpServerConfig }> {
  const resolvedServer = await maybeRefreshOAuth(server);

  try {
    return {
      result: await action(resolvedServer),
      server: resolvedServer,
    };
  } catch (error) {
    if (!mayRetry(error) || !isAuthFailure(error) || resolvedServer.authMode !== "oauth" || !resolvedServer.oauth) {
      throw hideSecrets(error, resolvedServer);
    }

    const refreshedServer = await maybeRefreshOAuth({
      ...resolvedServer,
      oauth: {
        ...resolvedServer.oauth,
        expiresAt: undefined,
      },
    }, true);

    if (
      refreshedServer.oauth?.accessToken === resolvedServer.oauth.accessToken &&
      refreshedServer.oauth?.refreshToken === resolvedServer.oauth.refreshToken
    ) {
      throw error;
    }

    return {
      result: await action(refreshedServer),
      server: refreshedServer,
    };
  }
}

export function toDiscoveredTool(tool: {
  name: string;
  description?: string;
  inputSchema: McpDiscoveredTool["inputSchema"];
  outputSchema?: unknown;
  annotations?: { readOnlyHint?: boolean; destructiveHint?: boolean };
}): McpDiscoveredTool {
  return {
    description: tool.description,
    // Kept whole: the inspector builds its form from it.
    inputSchema: tool.inputSchema,
    name: tool.name,
    outputSchema: tool.outputSchema,
    readOnly: tool.annotations?.readOnlyHint ?? false,
    isDestructive: tool.annotations?.destructiveHint === true,
  };
}

const checking = new WeakMap<McpServerConfig, Promise<McpInspectResponse>>();

/** A background check already on its way is shared: a slow server would otherwise pile them up. */
export function inspectMcpServer(server: McpServerConfig, source: McpLogSource): Promise<McpInspectResponse> {
  if (source !== "check") return inspect(server, source);
  let running = checking.get(server);
  if (!running) {
    running = inspect(server, source).finally(() => checking.delete(server));
    checking.set(server, running);
  }
  return running;
}

async function inspect(server: McpServerConfig, source: McpLogSource): Promise<McpInspectResponse> {
  try {
    const { result, server: resolvedServer } = await withOAuthRetry(server, async (resolved) => {
      const connection = await createConnectedClient(resolved, source);
      try {
        const toolsResult = connection.client.getServerCapabilities()?.tools
          ? await connection.client.listTools()
          : { tools: [] };

        const capabilities = connection.client.getServerCapabilities();
        // A server that fails to list these still works for its tools; the error is in the log.
        const prompts = capabilities?.prompts
          ? await listAllPages(async (cursor) => {
              const page = await connection.client.listPrompts({ cursor });
              return { items: page.prompts, nextCursor: page.nextCursor };
            }).catch(() => [])
          : [];
        const resources = capabilities?.resources
          ? await listAllPages(async (cursor) => {
              const page = await connection.client.listResources({ cursor });
              return { items: page.resources, nextCursor: page.nextCursor };
            }).catch(() => [])
          : [];

        const tools = toolsResult.tools.map(toDiscoveredTool);

        return {
          tools,
          prompts: prompts.map((prompt) => ({
            name: prompt.name,
            description: prompt.description,
            arguments: prompt.arguments,
          })),
          resources: resources.map((resource) => ({
            uri: resource.uri,
            name: resource.name,
            description: resource.description,
          })),
        };
      } finally {
        await connection.close();
      }
    });
    const { prompts, resources } = result;
    const tools: McpDiscoveredTool[] = result.tools;

    return {
      server: {
        ...resolvedServer,
        oauth: latestOAuth(resolvedServer) ?? resolvedServer.oauth,
        connectionStatus: "connected",
        errorMessage: undefined,
        needsAuth: false,
        lastCheckedAt: String(Date.now()),
        tools,
        prompts,
        resources,
      },
    };
  } catch (error) {
    return {
      server: {
        ...server,
        connectionStatus: "error",
        needsAuth: server.authMode === "oauth" && isAuthFailure(error),
        errorMessage:
          error instanceof Error ? error.message : "Could not connect to MCP server.",
        lastCheckedAt: String(Date.now()),
        tools: [],
      },
    };
  }
}

/** Checked by every path that runs a tool, so that no route can skip it. */
export function assertToolEnabled(server: McpServerConfig, toolName: string) {
  if (toolDecision(server.id, toolName) === "disabled") {
    throw new Error(`Tool "${toolName}" is turned off on server "${server.name}".`);
  }
}

export async function executeMcpTool(
  server: McpServerConfig,
  toolName: string,
  args: Record<string, unknown>,
  source: McpLogSource,
  signal?: AbortSignal,
  /** Runs again right before the call: permission can change while the connection opens. */
  stillPermitted: () => void = () => assertToolEnabled(server, toolName),
) {
  assertToolEnabled(server, toolName);

  let sent = false;
  const { result } = await withOAuthRetry(
    server,
    async (resolved) => {
      const { client } = await chatConnection(resolved, source);
      stillPermitted();
      sent = true;
      try {
        return await client.callTool({ name: toolName, arguments: args }, undefined, { signal });
      } catch (error) {
        if (isAuthFailure(error)) await closeChatSession(server.id);
        throw hideSecrets(error, resolved);
      }
    },
    // Once sent, a call is only repeated when it certainly did not run: one approval, one call.
    (error) => !sent || rejectedByTransport(error),
  );
  return result;
}

const CHAT_IDLE_MS = 5 * 60 * 1000;
type Connection = Awaited<ReturnType<typeof createConnectedClient>>;
type Kept = { target: string; token?: string; ready: Promise<Connection>; idle?: ReturnType<typeof setTimeout> };
const holder = globalThis as typeof globalThis & { mcpChat?: Map<string, Kept> };
const chatSessions = () => (holder.mcpChat ??= new Map<string, Kept>());

export async function closeChatSession(id: string) {
  const kept = chatSessions().get(id);
  if (!kept) return;
  chatSessions().delete(id);
  clearTimeout(kept.idle);
  await kept.ready.then((connection) => connection.close()).catch(() => undefined);
}

/** A server without `ping` still answered, so the session is alive. */
const answers = (client: Client) =>
  client.ping({ timeout: 5000 }).then(
    () => true,
    (error: { code?: number }) => error?.code === -32601,
  );

/**
 * One connection per server for the calls of the chat, so that a server that keeps state between
 * calls still has it. Replaced when the server, its sign-in or the session itself is gone.
 */
async function chatConnection(server: McpServerConfig, source: McpLogSource): Promise<Connection> {
  const target = connectionIdentity(server);
  const token = server.oauth?.accessToken;
  let kept = chatSessions().get(server.id);

  if (kept) {
    const connection = await kept.ready.catch(() => undefined);
    const alive = connection && kept.target === target && kept.token === token && (await answers(connection.client));
    if (chatSessions().get(server.id) !== kept) return chatConnection(server, source);
    if (alive) {
      keepChat(server.id, kept);
      return connection;
    }
    void closeChatSession(server.id);
  }

  kept = { target, token, ready: createConnectedClient(server, source) };
  chatSessions().set(server.id, kept);
  keepChat(server.id, kept);
  try {
    return await kept.ready;
  } catch (error) {
    if (chatSessions().get(server.id) === kept) chatSessions().delete(server.id);
    throw error;
  }
}

function keepChat(id: string, kept: Kept) {
  clearTimeout(kept.idle);
  kept.idle = setTimeout(() => void closeChatSession(id), CHAT_IDLE_MS);
  kept.idle.unref?.();
}

export async function withClient<T>(
  server: McpServerConfig,
  source: McpLogSource,
  action: (client: Client) => Promise<T>,
  mayRetry?: (error: unknown) => boolean,
) {
  const { result } = await withOAuthRetry(server, async (resolved) => {
    const { client, close } = await createConnectedClient(resolved, source);
    try {
      return await action(client);
    } catch (error) {
      throw hideSecrets(error, resolved);
    } finally {
      await close();
    }
  }, mayRetry);
  return result;
}

export async function getMcpPromptText(
  server: McpServerConfig,
  name: string,
  args: Record<string, string>,
) {
  return withClient(server, "test", async (client) => promptToText(await client.getPrompt({ name, arguments: args })));
}

export async function readMcpResourceText(server: McpServerConfig, uri: string) {
  return withClient(server, "test", async (client) => resourceToText(await client.readResource({ uri })));
}

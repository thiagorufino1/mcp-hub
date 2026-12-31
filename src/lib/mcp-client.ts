import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { SSEClientTransport } from "@modelcontextprotocol/sdk/client/sse.js";
import {
  getDefaultEnvironment,
  StdioClientTransport,
} from "@modelcontextprotocol/sdk/client/stdio.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

import { isToolExecutionAllowed } from "@/lib/mcp-authorization";
import { listAllPages, promptToText, resourceToText } from "@/lib/mcp-content";
import { recordMcpFailure, tapTransport } from "@/lib/mcp-log";
import { isOAuthTokenExpired, refreshMcpOAuthToken } from "@/lib/mcp-oauth";
import type {
  McpDiscoveredTool,
  McpInspectResponse,
  McpServerConfig,
  McpTransport,
} from "@/types/mcp";

type MutableMcpServer = Omit<McpServerConfig, "tools" | "connectionStatus"> & {
  tools?: McpDiscoveredTool[];
  connectionStatus?: McpServerConfig["connectionStatus"];
};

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

function isAuthFailure(error: unknown) {
  if (!(error instanceof Error)) {
    return false;
  }

  const message = error.message.toLowerCase();
  return (
    message.includes("401") ||
    message.includes("unauthorized") ||
    message.includes("invalid_token") ||
    message.includes("token expired") ||
    message.includes("expired token")
  );
}

async function resolveOAuthConfig(server: McpServerConfig) {
  if (server.authMode !== "oauth" || !server.oauth) {
    return server.oauth;
  }

  if (!isOAuthTokenExpired(server.oauth)) {
    return server.oauth;
  }

  return (await refreshMcpOAuthToken(server.oauth, server.url ?? "")) ?? server.oauth;
}

async function maybeRefreshOAuth(server: McpServerConfig, force = false) {
  if (server.authMode !== "oauth" || !server.oauth) {
    return server;
  }

  const refreshed = force
    ? await refreshMcpOAuthToken(server.oauth, server.url ?? "")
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
        stderr: "pipe",
        }),
      };
    }
    case "sse":
      return {
        server: resolvedServer,
        transport: new SSEClientTransport(new URL(server.url ?? ""), {
        requestInit: {
          headers: buildHeaders(resolvedServer),
        },
        }),
      };
    default:
      return {
        server: resolvedServer,
        transport: new StreamableHTTPClientTransport(new URL(server.url ?? ""), {
        requestInit: {
          headers: buildHeaders(resolvedServer),
        },
        }),
      };
  }
}

async function createConnectedClient(server: McpServerConfig) {
  const client = new Client(
    {
      name: "mcp-hub-ui",
      version: process.env["npm_package_version"] ?? "1.0.0",
    },
    {
      capabilities: {},
    },
  );
  const connection = await buildTransport(server);
  const transport = connection.transport;
  const resolvedServer = connection.server;
  const secrets = [
    ...Object.values(resolvedServer.env ?? {}),
    ...Object.values(resolvedServer.headers ?? {}),
    resolvedServer.oauth?.accessToken,
    resolvedServer.oauth?.refreshToken,
    resolvedServer.oauth?.clientSecret,
  ].filter((value): value is string => Boolean(value));
  try {
    await client.connect(tapTransport(transport, resolvedServer.id, secrets));
  } catch (error) {
    recordMcpFailure(resolvedServer.id, "connect", error, secrets);
    throw error;
  }

  return {
    client,
    server: resolvedServer,
    async close() {
      await transport.close().catch(() => undefined);
    },
  };
}

async function withOAuthRetry<T>(
  server: McpServerConfig,
  action: (resolvedServer: McpServerConfig) => Promise<T>,
): Promise<{ result: T; server: McpServerConfig }> {
  const resolvedServer = await maybeRefreshOAuth(server);

  try {
    return {
      result: await action(resolvedServer),
      server: resolvedServer,
    };
  } catch (error) {
    if (!isAuthFailure(error) || resolvedServer.authMode !== "oauth" || !resolvedServer.oauth) {
      throw error;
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

export function createInspectableServerConfig(server: MutableMcpServer): McpServerConfig {
  return {
    approvalMode: server.approvalMode ?? "never",
    approvedToolNames: server.approvedToolNames ?? [],
    args: server.args,
    command: server.command,
    connectionStatus: server.connectionStatus ?? "pending",
    enabled: server.enabled ?? true,
    description: server.description,
    env: server.env,
    errorMessage: server.errorMessage,
    headers: server.headers,
    authMode: server.authMode,
    oauth: server.oauth,
    id: server.id,
    lastCheckedAt: server.lastCheckedAt,
    name: server.name,
    tools: server.tools ?? [],
    prompts: server.prompts,
    resources: server.resources,
    transport: server.transport,
    url: server.url,
  };
}

export async function inspectMcpServer(server: McpServerConfig): Promise<McpInspectResponse> {
  try {
    const { result, server: resolvedServer } = await withOAuthRetry(server, async (resolved) => {
      const connection = await createConnectedClient(resolved);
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

        const tools = toolsResult.tools.map((tool) => ({
          description: tool.description,
          inputSchema:
            tool.inputSchema && typeof tool.inputSchema === "object"
              ? {
                  type: "object" as const,
                  properties: tool.inputSchema.properties,
                  required: tool.inputSchema.required,
                }
              : undefined,
          name: tool.name,
          readOnly: tool.annotations?.readOnlyHint ?? false,
          isDestructive: tool.annotations?.destructiveHint === true,
        }));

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
        approvedToolNames:
          server.approvalMode === "selected"
            ? server.approvedToolNames.filter((toolName) =>
                tools.some((tool) => tool.name === toolName),
              )
            : [],
        connectionStatus: "connected",
        errorMessage: undefined,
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
        errorMessage:
          error instanceof Error ? error.message : "Could not connect to MCP server.",
        lastCheckedAt: String(Date.now()),
        tools: [],
      },
    };
  }
}

export async function executeMcpTool(
  server: McpServerConfig,
  toolName: string,
  args: Record<string, unknown>,
) {
  if (!isToolExecutionAllowed(server, toolName)) {
    throw new Error(`Tool "${toolName}" is not approved for execution on server "${server.name}".`);
  }

  const { result, server: resolvedServer } = await withOAuthRetry(server, async (resolved) => {
    const { client, close } = await createConnectedClient(resolved);

    try {
      return await client.callTool({
        name: toolName,
        arguments: args,
      });
    } finally {
      await close();
    }
  });

  if (server.authMode === "oauth" && resolvedServer.oauth) {
    server.oauth = resolvedServer.oauth;
  }

  return result;
}

async function withClient<T>(
  server: McpServerConfig,
  action: (client: Client) => Promise<T>,
) {
  const { result } = await withOAuthRetry(server, async (resolved) => {
    const { client, close } = await createConnectedClient(resolved);
    try {
      return await action(client);
    } finally {
      await close();
    }
  });
  return result;
}

export async function getMcpPromptText(
  server: McpServerConfig,
  name: string,
  args: Record<string, string>,
) {
  return withClient(server, async (client) =>
    promptToText(await client.getPrompt({ name, arguments: args })),
  );
}

export async function readMcpResourceText(server: McpServerConfig, uri: string) {
  return withClient(server, async (client) => resourceToText(await client.readResource({ uri })));
}

export function supportsOpenAIMcpTool(server: McpServerConfig) {
  return server.transport === "streamable-http" && server.connectionStatus === "connected";
}

export function getRemoteMcpHeaders(server: McpServerConfig) {
  return buildHeaders(server);
}

export function describeMcpTransport(transport: McpTransport) {
  switch (transport) {
    case "stdio":
      return "STDIO";
    case "sse":
      return "SSE";
    default:
      return "Streamable HTTP";
  }
}

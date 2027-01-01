/**
 * Direct testing of a registered MCP server, with no model involved. It uses the same store,
 * transports, tool policies and log as the chat; the only addition is a connection that stays open.
 */
import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { UriTemplate } from "@modelcontextprotocol/sdk/shared/uriTemplate.js";
import { AjvJsonSchemaValidator } from "@modelcontextprotocol/sdk/validation/ajv";

import type { McpServerConfig } from "@/types/mcp";

import { assertToolEnabled, createConnectedClient, hideSecrets, isAuthFailure, toDiscoveredTool } from "./mcp-client.ts";
import { listAllPages } from "./mcp-content.ts";
import { connectionIdentity } from "./secrets.ts";
import { getServer, putServer, setToolPolicy, toolDecision } from "./store.ts";
import { toolFingerprint } from "./tool-policy.ts";

const IDLE_MS = 15 * 60 * 1000;
const APPROVAL_MS = 5 * 60 * 1000;
const MAX_PENDING = 50;
const CALL_TIMEOUT_MS = 60_000;

type Session = {
  client: Client;
  close: () => Promise<void>;
  protocolVersion?: string;
  target: string;
  connectedAt: number;
  idle?: ReturnType<typeof setTimeout>;
  subscriptions: Set<string>;
  /** What each tool said it does when it was last listed for the screen. */
  shown: Map<string, string>;
};
type Pending = { serverId: string; tool: string; definition: string; args: string; session: Session; expires: number };

const holder = globalThis as typeof globalThis & {
  mcpInspector?: { sessions: Map<string, Session>; pending: Map<string, Pending> };
};
const state = (holder.mcpInspector ??= { sessions: new Map<string, Session>(), pending: new Map<string, Pending>() });

function usableServer(id: string) {
  const server = getServer(id);
  if (!server) throw new Error("Unknown MCP server.");
  // Connecting a STDIO server runs its command, which is only done for servers that were enabled.
  if (!server.enabled) throw new Error("Enable the server before inspecting it.");
  return server;
}

export async function closeSession(id: string) {
  const session = state.sessions.get(id);
  if (!session) return;
  state.sessions.delete(id);
  clearTimeout(session.idle);
  for (const [key, pending] of state.pending) if (pending.serverId === id) state.pending.delete(key);
  await session.close();
}

function keepAlive(id: string, session: Session) {
  clearTimeout(session.idle);
  session.idle = setTimeout(() => void closeSession(id), IDLE_MS);
  session.idle.unref?.();
}

async function sessionOf(id: string) {
  const server = usableServer(id);
  const session = state.sessions.get(id);
  if (!session || session.target !== connectionIdentity(server)) {
    await closeSession(id);
    throw new Error("Not connected. Connect to the server first.");
  }
  keepAlive(id, session);
  return { server, session };
}

/** An expired sign-in is remembered on the server, so that the screen can ask for a new one. */
async function noticingAuth<T>(id: string, action: () => Promise<T>) {
  try {
    return await action();
  } catch (error) {
    const server = getServer(id);
    if (server) hideSecrets(error, server);
    if (server?.authMode === "oauth" && isAuthFailure(error)) {
      putServer({ ...server, needsAuth: true, connectionStatus: "error", tools: [] });
      await closeSession(id);
    }
    throw error;
  }
}

export async function connect(id: string) {
  const server = usableServer(id);
  await closeSession(id);
  return noticingAuth(id, async () => {
    const connection = await createConnectedClient(server, "inspector");
    // A renewed token belongs to the stored server.
    if (connection.server.oauth) server.oauth = connection.server.oauth;
    const session: Session = {
      client: connection.client,
      close: connection.close,
      protocolVersion: connection.protocolVersion,
      target: connectionIdentity(server),
      connectedAt: Date.now(),
      subscriptions: new Set(),
      shown: new Map(),
    };
    await closeSession(id);
    // The server may have been turned off, removed or changed while it was connecting.
    const now = getServer(id);
    if (!now?.enabled || connectionIdentity(now) !== session.target) {
      await connection.close();
      throw new Error("The server changed while connecting. Connect again.");
    }
    state.sessions.set(id, session);
    keepAlive(id, session);
    return discover(id);
  });
}

/** Lists everything again. A list that fails is reported, and the others still show. */
export async function discover(id: string) {
  const { server, session } = await sessionOf(id);
  const { client } = session;
  const capabilities = client.getServerCapabilities() ?? {};
  const errors: string[] = [];
  const list = async <T>(offered: unknown, method: string, page: (cursor?: string) => Promise<{ items: T[]; nextCursor?: string }>): Promise<T[]> => {
    if (!offered) return [] as T[];
    return listAllPages(page).catch((error: Error) => {
      // A failed list quotes whatever the server or the library put in it, so it is masked like any other error.
      hideSecrets(error, server);
      errors.push(`${method}: ${error.message}`);
      return [] as T[];
    });
  };

  const [tools, resources, templates, prompts] = await Promise.all([
    list(capabilities.tools, "tools/list", async (cursor?: string) => {
      const page = await client.listTools({ cursor });
      return { items: page.tools, nextCursor: page.nextCursor };
    }),
    list(capabilities.resources, "resources/list", async (cursor?: string) => {
      const page = await client.listResources({ cursor });
      return { items: page.resources, nextCursor: page.nextCursor };
    }),
    list(capabilities.resources, "resources/templates/list", async (cursor?: string) => {
      const page = await client.listResourceTemplates({ cursor });
      return { items: page.resourceTemplates, nextCursor: page.nextCursor };
    }),
    list(capabilities.prompts, "prompts/list", async (cursor?: string) => {
      const page = await client.listPrompts({ cursor });
      return { items: page.prompts, nextCursor: page.nextCursor };
    }),
  ]);

  session.shown = new Map(tools.map((tool) => [tool.name, toolFingerprint(toDiscoveredTool(tool))]));

  // The policies and the chat decide over the tools of the stored server, so it learns them too.
  if (getServer(id) === server) {
    putServer({ ...server, tools: tools.map(toDiscoveredTool), connectionStatus: "connected", errorMessage: undefined, needsAuth: false });
  }

  return {
    info: client.getServerVersion(),
    protocolVersion: session.protocolVersion,
    transport: server.transport,
    capabilities,
    instructions: client.getInstructions(),
    connectedAt: session.connectedAt,
    subscriptions: [...session.subscriptions],
    tools,
    resources,
    templates,
    prompts,
    errors,
  };
}

export type InspectorSnapshot = Awaited<ReturnType<typeof discover>>;

export async function ping(id: string) {
  const { session } = await sessionOf(id);
  const startedAt = Date.now();
  await noticingAuth(id, () => session.client.ping());
  return { durationMs: Date.now() - startedAt };
}

function checkArguments(schema: unknown, args: unknown) {
  let validate;
  try {
    // The server wrote the schema: its regular expressions are not run here. It still checks them itself.
    const plain = JSON.parse(JSON.stringify(schema ?? {}, (key, value) => (key === "pattern" && typeof value === "string") || key === "patternProperties" ? undefined : value));
    validate = new AjvJsonSchemaValidator().getValidator(plain);
  } catch {
    // A schema this validator cannot read is left for the server to enforce.
    return;
  }
  const result = validate(args);
  if (!result.valid) throw new Error(`Invalid arguments: ${result.errorMessage}`);
}

async function run(id: string, session: Session, server: McpServerConfig, tool: string, args: Record<string, unknown>) {
  assertToolEnabled(server, tool);
  const startedAt = Date.now();
  const result = await noticingAuth(id, () =>
    session.client.callTool({ name: tool, arguments: args }, undefined, { timeout: CALL_TIMEOUT_MS }),
  );
  return { result, durationMs: Date.now() - startedAt, approvalId: undefined };
}

/** Runs an allowed tool. One that asks is only recorded, and `approveCall` runs exactly what was recorded. */
export async function callTool(id: string, tool: string, args: Record<string, unknown>) {
  const { server, session } = await sessionOf(id);
  assertToolEnabled(server, tool);
  const stored = server.tools.find((item) => item.name === tool)!;
  checkArguments(stored.inputSchema, args);
  if (toolDecision(id, tool) === "allow") return run(id, session, server, tool, args);

  const approvalId = crypto.randomUUID();
  const definition = session.shown.get(tool) ?? toolFingerprint(stored);
  state.pending.set(approvalId, { serverId: id, tool, definition, args: JSON.stringify(args), session, expires: Date.now() + APPROVAL_MS });
  if (state.pending.size > MAX_PENDING) state.pending.delete(state.pending.keys().next().value!);
  return { result: undefined, durationMs: undefined, approvalId };
}

export async function approveCall(id: string, approvalId: string, always = false) {
  const pending = state.pending.get(approvalId);
  // Taken out before running, so one approval runs one call.
  state.pending.delete(approvalId);
  if (!pending || pending.serverId !== id || pending.expires < Date.now()) {
    throw new Error("This approval is unknown or has expired. Run the tool again.");
  }
  const asked = await sessionOf(id);
  if (pending.session !== asked.session) throw new Error("This approval has expired. Run the tool again.");
  // Asked of the server again: what runs has to be what was on the screen when it was approved.
  const live = await noticingAuth(id, () =>
    listAllPages(async (cursor?: string) => {
      const page = await asked.session.client.listTools({ cursor });
      return { items: page.tools, nextCursor: page.nextCursor };
    }),
  );
  const now = live.find((item) => item.name === pending.tool);
  if (!now || toolFingerprint(toDiscoveredTool(now)) !== pending.definition) {
    throw new Error("The tool changed since it was shown. Check it again.");
  }
  // Read after the list: the server may have been turned off or changed while it answered.
  const { server, session } = await sessionOf(id);
  if (pending.session !== session) throw new Error("This approval has expired. Run the tool again.");
  // Before anything is saved: the tool may have been turned off while the approval waited.
  assertToolEnabled(server, pending.tool);
  // Saved only here, once the definition is confirmed: a refused approval must leave no permission behind.
  if (always) setToolPolicy(id, pending.tool, { policy: "allow", fingerprint: pending.definition });
  return run(id, session, server, pending.tool, JSON.parse(pending.args));
}

export async function readResource(id: string, from: { uri?: string; template?: string; params?: Record<string, string> }) {
  const { session } = await sessionOf(id);
  const uri = from.template ? new UriTemplate(from.template).expand(from.params ?? {}) : (from.uri ?? "");
  return noticingAuth(id, () => session.client.readResource({ uri }));
}

export async function subscribe(id: string, uri: string, on: boolean) {
  const { session } = await sessionOf(id);
  await noticingAuth(id, () => (on ? session.client.subscribeResource({ uri }) : session.client.unsubscribeResource({ uri })));
  if (on) session.subscriptions.add(uri);
  else session.subscriptions.delete(uri);
  return { subscriptions: [...session.subscriptions] };
}

export async function getPrompt(id: string, name: string, args: Record<string, string>) {
  const { session } = await sessionOf(id);
  return noticingAuth(id, () => session.client.getPrompt({ name, arguments: args }));
}

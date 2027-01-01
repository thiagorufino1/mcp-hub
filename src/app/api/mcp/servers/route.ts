import { z } from "zod";

import { fail, readRequest } from "@/lib/api-route";
import { McpServerSchema } from "@/lib/chat-tools";
import { closeChatSession, inspectMcpServer } from "@/lib/mcp-client";
import { closeSession } from "@/lib/mcp-inspector";
import { validateMcpJson, parseMcpJson } from "@/lib/mcp-import";
import { takeAuthorized } from "@/lib/oauth-pending";
import { connectionIdentity, redactServer } from "@/lib/secrets";
import {
  allServers,
  getServer,
  listPolicies,
  listServers,
  mergeServer,
  putServer,
  removeServer,
  setToolPolicy,
} from "@/lib/store";
import type { McpServerConfig } from "@/types/mcp";

const Id = z.string().max(80);
const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("list") }),
  z.object({ action: z.literal("save"), server: McpServerSchema, oauthState: z.string().optional() }),
  z.object({ action: z.literal("remove"), id: Id }),
  z.object({ action: z.literal("enable"), id: Id, enabled: z.boolean() }),
  z.object({ action: z.literal("check"), id: Id, source: z.enum(["check", "test"]) }),
  z.object({ action: z.literal("import"), text: z.string().max(200_000) }),
  z.object({
    action: z.literal("policy"),
    id: Id,
    // A list changes a whole group at once.
    tool: z.union([z.string().max(200), z.array(z.string().max(200)).min(1).max(1000)]),
    policy: z.enum(["ask", "allow", "block"]).optional(),
    enabled: z.boolean().optional(),
    // The definition shown when "always allow" was chosen.
    fingerprint: z.string().max(1_000_000).optional(),
  }),
]);

const everything = () => Response.json({ servers: listServers(), policies: listPolicies() });

export async function POST(request: Request) {
  const { data, response } = await readRequest(request, Body);
  if (response) return response;

  try {
    switch (data.action) {
      case "save":
        return await save(data.server as McpServerConfig, data.oauthState);
      case "remove":
        await Promise.all([closeSession(data.id), closeChatSession(data.id)]);
        removeServer(data.id);
        break;
      case "enable": {
        const server = getServer(data.id);
        if (!server) return fail("Unknown MCP server.", 404);
        if (!data.enabled) await Promise.all([closeSession(data.id), closeChatSession(data.id)]);
        putServer({ ...server, enabled: data.enabled, connectionStatus: "pending", errorMessage: undefined, tools: [] });
        if (data.enabled) await check(data.id, "test");
        break;
      }
      case "check":
        await check(data.id, data.source);
        break;
      case "import": {
        const names = allServers().map((server) => server.name);
        const validation = validateMcpJson(data.text, names);
        if (validation.status !== "valid") return fail("Invalid mcp.json.", 400);
        // Stored disabled: importing starts no process and opens no connection.
        const parsed = parseMcpJson(data.text, names);
        parsed.servers.forEach(putServer);
        return Response.json({
          servers: listServers(),
          policies: listPolicies(),
          imported: parsed.servers.map((server) => server.name),
          unexpanded: parsed.unexpanded,
        });
      }
      case "policy":
        for (const tool of [data.tool].flat()) setToolPolicy(data.id, tool, { policy: data.policy, enabled: data.enabled, fingerprint: data.fingerprint });
        break;
    }
    return everything();
  } catch (error) {
    return fail(error);
  }
}

async function check(id: string, source: "check" | "test") {
  const server = getServer(id);
  if (!server?.enabled) return;
  const { server: result } = await inspectMcpServer(server, source);
  // The server may have been edited or removed while it was being checked.
  if (getServer(id) === server) putServer(result);
}

async function save(form: McpServerConfig, oauthState: string | undefined) {
  const previous = getServer(form.id);
  const merged = mergeServer({ ...form, tools: previous?.tools ?? [], connectionStatus: "pending" });
  const tokens = oauthState ? takeAuthorized(oauthState, merged.url ?? "") : undefined;
  if (tokens) merged.oauth = { ...merged.oauth, ...tokens, grantedAt: Date.now() };

  // A server that is off is only stored: checking it would run its command or open its connection.
  if (!merged.enabled) {
    await Promise.all([closeSession(merged.id), closeChatSession(merged.id)]);
    putServer({ ...merged, tools: [], errorMessage: undefined });
    return everything();
  }

  const { server } = await inspectMcpServer(merged, "test");
  // Removed, turned off or changed while it was being tried: what the person did last stands.
  const now = getServer(form.id);
  if (previous && (!now || (previous.enabled && !now.enabled) || connectionIdentity(now) !== connectionIdentity(previous))) {
    return Response.json({ error: "The server changed while it was being saved. Try again." }, { status: 409 });
  }
  if (server.connectionStatus !== "connected") {
    if (previous && server.needsAuth) putServer({ ...previous, connectionStatus: "error", needsAuth: true, errorMessage: server.errorMessage, tools: [] });
    return Response.json({ error: server.errorMessage ?? "Could not connect to MCP server.", server: redactServer(server) }, { status: 422 });
  }
  putServer(server);
  return everything();
}

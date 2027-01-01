import { z } from "zod";

import { fail, readRequest } from "@/lib/api-route";
import * as inspector from "@/lib/mcp-inspector";
import { getServer } from "@/lib/store";

const id = z.string().max(80);
const strings = z.record(z.string(), z.string().max(8000));
const uri = z.string().min(1).max(4000);
const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("connect"), id }),
  z.object({ action: z.literal("disconnect"), id }),
  z.object({ action: z.literal("refresh"), id }),
  z.object({ action: z.literal("ping"), id }),
  z.object({ action: z.literal("call"), id, tool: z.string().max(200), args: z.record(z.string(), z.unknown()) }),
  z.object({ action: z.literal("approve"), id, approvalId: z.string().max(80), always: z.boolean().optional() }),
  z.object({ action: z.literal("read"), id, uri: uri.optional(), template: uri.optional(), params: strings.optional() }),
  z.object({ action: z.literal("subscribe"), id, uri, on: z.boolean() }),
  z.object({ action: z.literal("prompt"), id, name: z.string().max(200), args: strings }),
]);

const MAX_RESPONSE = 2_000_000;

export async function POST(request: Request) {
  const { data, response } = await readRequest(request, Body);
  if (response) return response;

  try {
    const result = await handle(data);
    const text = JSON.stringify(result);
    if (text.length > MAX_RESPONSE) return fail(`The response is too large to show (${text.length} characters).`, 413);
    return new Response(text, { headers: { "Content-Type": "application/json" } });
  } catch (error) {
    // Tells the screen to offer a new sign-in rather than only showing the error.
    const needsAuth = Boolean(getServer(data.id)?.needsAuth);
    return Response.json({ error: error instanceof Error ? error.message : "Request failed.", needsAuth }, { status: 422 });
  }
}

async function handle(data: z.infer<typeof Body>): Promise<object> {
  switch (data.action) {
    case "connect":
      return inspector.connect(data.id);
    case "disconnect":
      await inspector.closeSession(data.id);
      return {};
    case "refresh":
      return inspector.discover(data.id);
    case "ping":
      return inspector.ping(data.id);
    case "call":
      return inspector.callTool(data.id, data.tool, data.args);
    case "approve":
      return inspector.approveCall(data.id, data.approvalId, data.always);
    case "read":
      return inspector.readResource(data.id, data);
    case "subscribe":
      return inspector.subscribe(data.id, data.uri, data.on);
    case "prompt":
      return inspector.getPrompt(data.id, data.name, data.args);
  }
}

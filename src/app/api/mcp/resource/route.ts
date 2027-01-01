import { z } from "zod";

import { fail, readRequest } from "@/lib/api-route";
import { readMcpResourceText } from "@/lib/mcp-client";
import { getServer } from "@/lib/store";

const Body = z.object({
  serverId: z.string().max(80),
  uri: z.string().min(1).max(2000),
});

export async function POST(request: Request) {
  const { data, response } = await readRequest(request, Body);
  if (response) return response;

  const server = getServer(data.serverId);
  if (!server?.enabled) return fail("Unknown or disabled MCP server.", 404);

  try {
    return Response.json({ text: await readMcpResourceText(server, data.uri) });
  } catch (error) {
    return fail(error);
  }
}

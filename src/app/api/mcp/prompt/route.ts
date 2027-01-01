import { z } from "zod";

import { fail, readRequest } from "@/lib/api-route";
import { getMcpPromptText } from "@/lib/mcp-client";
import { getServer } from "@/lib/store";

const Body = z.object({
  serverId: z.string().max(80),
  name: z.string().min(1).max(200),
  args: z.record(z.string(), z.string()).optional().default({}),
});

export async function POST(request: Request) {
  const { data, response } = await readRequest(request, Body);
  if (response) return response;

  const server = getServer(data.serverId);
  if (!server?.enabled) return fail("Unknown or disabled MCP server.", 404);

  try {
    return Response.json({ text: await getMcpPromptText(server, data.name, data.args) });
  } catch (error) {
    return fail(error);
  }
}

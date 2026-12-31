import { z } from "zod";

import { rejectUnsafeApiRequest } from "@/lib/local-api-request";
import { getMcpPromptText } from "@/lib/mcp-client";
import { normalizeServerPayload } from "@/lib/mcp-server-payload";
import type { McpServerConfig } from "@/types/mcp";

const BodySchema = z.object({
  server: z.record(z.string(), z.unknown()),
  name: z.string().min(1),
  args: z.record(z.string(), z.string()).optional().default({}),
});

export async function POST(request: Request) {
  const rejected = rejectUnsafeApiRequest(request);
  if (rejected) return rejected;

  const body = BodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) {
    return Response.json({ error: "Invalid prompt request." }, { status: 400 });
  }

  const normalized = normalizeServerPayload(body.data.server as Partial<McpServerConfig>);
  if ("error" in normalized) {
    return Response.json({ error: normalized.error }, { status: 400 });
  }

  try {
    const text = await getMcpPromptText(normalized.server, body.data.name, body.data.args);
    return Response.json({ text });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Failed to get the MCP prompt." },
      { status: 422 },
    );
  }
}

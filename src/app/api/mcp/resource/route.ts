import { z } from "zod";

import { rejectUnsafeApiRequest } from "@/lib/local-api-request";
import { readMcpResourceText } from "@/lib/mcp-client";
import { normalizeServerPayload } from "@/lib/mcp-server-payload";
import type { McpServerConfig } from "@/types/mcp";

const BodySchema = z.object({
  server: z.record(z.string(), z.unknown()),
  uri: z.string().min(1),
});

export async function POST(request: Request) {
  const rejected = rejectUnsafeApiRequest(request);
  if (rejected) return rejected;

  const body = BodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) {
    return Response.json({ error: "Invalid resource request." }, { status: 400 });
  }

  const normalized = normalizeServerPayload(body.data.server as Partial<McpServerConfig>);
  if ("error" in normalized) {
    return Response.json({ error: normalized.error }, { status: 400 });
  }

  try {
    const text = await readMcpResourceText(normalized.server, body.data.uri);
    return Response.json({ text });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Failed to read the MCP resource." },
      { status: 422 },
    );
  }
}

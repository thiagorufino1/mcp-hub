import { rejectUnsafeApiRequest } from "@/lib/local-api-request";
import { executeMcpTool } from "@/lib/mcp-client";
import { isToolExecutionAllowed } from "@/lib/mcp-authorization";
import { isRecord, normalizeServerPayload } from "@/lib/mcp-server-payload";
import type { McpServerConfig } from "@/types/mcp";

export async function POST(request: Request) {
  const rejected = rejectUnsafeApiRequest(request);
  if (rejected) return rejected;

  let body: { server?: Partial<McpServerConfig>; toolName?: string; args?: unknown };

  try {
    body = (await request.json()) as { server?: Partial<McpServerConfig>; toolName?: string; args?: unknown };
  } catch {
    return Response.json({ error: "Invalid request body." }, { status: 400 });
  }

  const normalized = normalizeServerPayload(body.server ?? {});
  if ("error" in normalized) {
    return Response.json({ error: normalized.error }, { status: 400 });
  }

  if (typeof body.toolName !== "string" || body.toolName.trim().length === 0) {
    return Response.json({ error: "toolName is required." }, { status: 400 });
  }

  const toolName = body.toolName.trim();
  if (!isToolExecutionAllowed(normalized.server, toolName)) {
    return Response.json({ error: `Tool "${toolName}" is not approved for execution.` }, { status: 403 });
  }

  if (!isRecord(body.args)) {
    return Response.json({ error: "args must be a JSON object." }, { status: 400 });
  }

  try {
    const result = await executeMcpTool(normalized.server, toolName, body.args);
    return Response.json({ ok: true, result });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Failed to execute MCP tool." },
      { status: 422 },
    );
  }
}

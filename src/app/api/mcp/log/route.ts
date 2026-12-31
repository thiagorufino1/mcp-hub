import { z } from "zod";

import { rejectUnsafeApiRequest } from "@/lib/local-api-request";
import { clearMcpLog, readMcpLog } from "@/lib/mcp-log";

const BodySchema = z.object({ serverId: z.string().min(1), clear: z.boolean().optional() });

export async function POST(request: Request) {
  const rejected = rejectUnsafeApiRequest(request);
  if (rejected) return rejected;

  const body = BodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) {
    return Response.json({ error: "serverId is required." }, { status: 400 });
  }

  if (body.data.clear) clearMcpLog(body.data.serverId);
  return Response.json({ entries: readMcpLog(body.data.serverId) });
}

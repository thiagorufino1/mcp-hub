import { z } from "zod";

import { fail, readRequest } from "@/lib/api-route";
import { diagnoseModel, diagnoseServer } from "@/lib/diagnose";
import { getModel, getServer, resolveModelConfig } from "@/lib/store";
import type { LLMConfig } from "@/types/llm-config";

const Id = z.string().max(80);
const Body = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("model"),
    id: Id.optional(),
    // What is on the form, which may not be saved yet.
    config: z.record(z.string(), z.string().max(4000)).optional(),
  }),
  z.object({ kind: z.literal("server"), id: Id }),
]);

export async function POST(request: Request) {
  const { data, response } = await readRequest(request, Body);
  if (response) return response;

  try {
    if (data.kind === "server") {
      const server = getServer(data.id);
      if (!server) return fail("Unknown MCP server.", 404);
      // Diagnosing a STDIO server runs its command, which only enabled servers may do.
      if (!server.enabled) return fail("Enable the server before diagnosing it.", 409);
      return Response.json(await diagnoseServer(server));
    }
    const form = (data.config as unknown as LLMConfig | undefined) ?? (data.id ? getModel(data.id)?.config : undefined);
    if (!form) return fail("Unknown model.", 404);
    return Response.json(await diagnoseModel(resolveModelConfig(form, data.id)));
  } catch (error) {
    return fail(error);
  }
}

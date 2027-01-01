import { z } from "zod";

import { MAX_BACKUP_SIZE } from "@/lib/backup-limit";
import { fail, readRequest } from "@/lib/api-route";
import { createBackup, previewBackup, restoreBackup } from "@/lib/backup";
import { closeChatSession } from "@/lib/mcp-client";
import { closeSession } from "@/lib/mcp-inspector";

const password = z.string().min(8).max(200).optional();
// A tool's whole schema is in the file, so a large set of rules makes a large file.
const content = z.string().max(MAX_BACKUP_SIZE);
const Body = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("export"),
    password,
    // What only the browser holds goes along.
    extras: z.object({
      prompts: z.array(z.object({ id: z.string().max(80), content: z.string().max(100_000) }).passthrough()).max(100),
      activePromptId: z.string().max(80).nullable(),
      preferences: z.object({ locale: z.enum(["en", "pt-BR"]), theme: z.enum(["light", "dark", "system"]) }),
    }),
  }),
  z.object({ action: z.literal("preview"), content }),
  z.object({
    action: z.literal("import"),
    content,
    password: z.string().max(200).optional(),
    replace: z.array(z.string().max(90)).max(200),
    restoreAllow: z.boolean(),
    restoreSignIns: z.boolean(),
    trustAddresses: z.boolean(),
  }),
]);

export async function POST(request: Request) {
  const { data, response } = await readRequest(request, Body);
  if (response) return response;

  try {
    if (data.action === "export") return Response.json({ content: createBackup(data.extras, data.password) });
    if (data.action === "preview") return Response.json(previewBackup(data.content));
    const result = restoreBackup(data.content, data);
    await Promise.all(result.serverIds.flatMap((id) => [closeSession(id), closeChatSession(id)]));
    return Response.json(result);
  } catch (error) {
    return fail(error);
  }
}

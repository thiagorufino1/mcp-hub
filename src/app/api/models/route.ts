import { generateText } from "ai";
import { z } from "zod";

import { getModel } from "@/lib/ai-provider";
import { fail, readRequest } from "@/lib/api-route";
import { redactSecrets } from "@/lib/redact";
import { listModels, removeModel, resolveModelConfig, saveModel } from "@/lib/store";
import type { LLMConfig } from "@/types/llm-config";

const field = z.string().max(4000).optional();
const Config = z.object({
  provider: z.enum(["openai", "azure", "bedrock", "google", "ollama", "anthropic", "groq", "xai", "mistral", "deepseek"]),
  apiKey: field,
  model: field,
  endpoint: field,
  deployment: field,
  apiVersion: field,
  accessKeyId: field,
  secretKey: field,
  sessionToken: field,
  region: field,
  modelId: field,
  baseUrl: field,
});
const Id = z.string().max(80);
const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("list") }),
  z.object({ action: z.literal("save"), id: Id.optional(), name: z.string().max(60), config: Config }),
  z.object({ action: z.literal("remove"), id: Id }),
  z.object({ action: z.literal("test"), id: Id.optional(), config: Config.optional() }),
]);

export async function POST(request: Request) {
  const { data, response } = await readRequest(request, Body);
  if (response) return response;

  try {
    if (data.action === "save") {
      const id = saveModel({ id: data.id, name: data.name, config: data.config as LLMConfig });
      return Response.json({ id, models: listModels() });
    }
    if (data.action === "remove") removeModel(data.id);
    if (data.action === "test") return await test(data.id, data.config as LLMConfig | undefined);
    return Response.json({ models: listModels() });
  } catch (error) {
    return fail(error);
  }
}

async function test(id: string | undefined, given: LLMConfig | undefined) {
  const stored = id ? listModels().find((entry) => entry.id === id) : undefined;
  const form = given ?? stored?.config;
  if (!form) return Response.json({ ok: false, error: "Unknown model." });

  let config = form;
  try {
    config = resolveModelConfig(form, id);
    const result = await generateText({
      model: getModel(config),
      messages: [{ role: "user", content: 'Say "ok" in exactly one word.' }],
      maxOutputTokens: 16,
      abortSignal: AbortSignal.timeout(30_000),
    });
    return Response.json({ ok: true, text: result.text });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Connection failed";
    return Response.json({ ok: false, error: redactSecrets(message, config) });
  }
}

import { randomBytes } from "node:crypto";

import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  isStepCount,
  jsonSchema,
  streamText,
  tool,
  toUIMessageStream,
  type ToolSet,
  type UIMessage,
} from "ai";
import { z } from "zod";

import { getModel } from "@/lib/ai-provider";
import {
  McpServerSchema,
  buildInstructions,
  buildToolConversationContent,
  extractErrorMessage,
  extractToolResultText,
  resolveLiveMcpServers,
  resultIndicatesError,
  truncate,
} from "@/lib/chat-tools";
import { rejectUnsafeApiRequest } from "@/lib/local-api-request";
import { getApprovedTools } from "@/lib/mcp-authorization";
import { executeMcpTool } from "@/lib/mcp-client";
import {
  claimApprovals,
  policyKey,
  resolvePolicy,
  toolFunctionName,
  type ToolPolicies,
} from "@/lib/tool-policy";
import type { LLMConfig } from "@/types/llm-config";
import type { McpServerConfig } from "@/types/mcp";

// New on every run: an approval signed by a previous process is not accepted.
const approvalSecret = randomBytes(32).toString("hex");
const usedApprovals = new Set<string>();

const BodySchema = z.object({
  customPrompt: z.string().max(8000).optional(),
  llmConfig: z.object({ provider: z.string() }).passthrough(),
  mcpServers: z.array(McpServerSchema).max(40).optional().default([]),
  messages: z.array(z.object({ role: z.enum(["user", "assistant"]) }).passthrough()).min(1).max(200),
  toolPolicies: z
    .record(z.string(), z.object({ policy: z.enum(["ask", "allow", "block"]), fingerprint: z.string() }))
    .optional()
    .default({}),
});

export async function POST(request: Request) {
  const rejected = rejectUnsafeApiRequest(request);
  if (rejected) return rejected;

  const parsed = BodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: parsed.error.issues[0]?.message ?? "Validation error." }, { status: 400 });
  }

  const { customPrompt, llmConfig, mcpServers, toolPolicies } = parsed.data;
  const messages = parsed.data.messages as unknown as UIMessage[];

  if (!claimApprovals(messages, usedApprovals)) {
    return Response.json({ error: "This tool approval was already used." }, { status: 409 });
  }

  try {
    const servers = await resolveLiveMcpServers(mcpServers as McpServerConfig[]);
    const { tools, toolApproval } = buildTools(servers, toolPolicies);
    const startedAt = Date.now();

    const result = streamText({
      model: getModel(llmConfig as unknown as LLMConfig),
      instructions: buildInstructions(customPrompt, servers),
      messages: await convertToModelMessages(messages, { tools, ignoreIncompleteToolCalls: true }),
      tools,
      toolApproval,
      experimental_toolApprovalSecret: approvalSecret,
      stopWhen: isStepCount(6),
      abortSignal: request.signal,
    });

    return createUIMessageStreamResponse({
      stream: toUIMessageStream({
        stream: result.stream,
        tools,
        onError: extractErrorMessage,
        messageMetadata: ({ part }) =>
          part.type === "finish"
            ? { usage: part.totalUsage, durationMs: Date.now() - startedAt }
            : undefined,
      }),
    });
  } catch (error) {
    return Response.json({ error: extractErrorMessage(error) }, { status: 500 });
  }
}

function buildTools(servers: McpServerConfig[], policies: ToolPolicies) {
  const tools: ToolSet = {};
  const toolApproval: Record<string, "user-approval" | "not-applicable"> = {};

  for (const server of servers) {
    for (const definition of getApprovedTools(server)) {
      const policy = resolvePolicy(policies[policyKey(server.id, definition.name)], definition);
      if (policy === "block") continue;

      const name = toolFunctionName(server.id, definition.name);
      toolApproval[name] = policy === "allow" ? "not-applicable" : "user-approval";
      tools[name] = tool({
        description: [`MCP tool ${definition.name} on server ${server.name}.`, definition.description]
          .filter(Boolean)
          .join(" "),
        inputSchema: jsonSchema(
          (definition.inputSchema ?? { type: "object", properties: {} }) as Parameters<typeof jsonSchema>[0],
        ),
        execute: async (input) => {
          const startedAt = Date.now();
          const args = input && typeof input === "object" ? (input as Record<string, unknown>) : {};
          try {
            const result = await executeMcpTool(server, definition.name, args);
            return {
              text: truncate(extractToolResultText(result), 100_000),
              forModel: buildToolConversationContent(result),
              isError: resultIndicatesError(result),
              durationMs: Date.now() - startedAt,
              raw: result,
            };
          } catch (error) {
            const text = extractErrorMessage(error);
            return { text, forModel: `Tool ${definition.name} failed: ${text}`, isError: true, durationMs: Date.now() - startedAt };
          }
        },
        toModelOutput: ({ output }) => {
          const value = (output as { forModel: string }).forModel;
          return { type: "text", value };
        },
      });
    }
  }

  return { tools, toolApproval };
}

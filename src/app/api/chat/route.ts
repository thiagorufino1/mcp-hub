import { rejectUnsafeApiRequest } from "@/lib/local-api-request";
import { jsonSchema, isStepCount, streamText, tool } from "ai";
import type { ModelMessage } from "ai";
import type { ToolSet } from "ai";
import { z } from "zod";

import { getModel } from "@/lib/ai-provider";
import { getApprovedTools } from "@/lib/mcp-authorization";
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
import { toolFunctionName } from "@/lib/tool-policy";
import { executeMcpTool } from "@/lib/mcp-client";
import type { ChatStreamEvent, Message, TokenUsage } from "@/types/chat";
import type { AppLocale } from "@/lib/i18n";
import type { LLMConfig } from "@/types/llm-config";
import type { McpServerConfig } from "@/types/mcp";

const ChatRequestBodySchema = z.object({
  customPrompt: z.string().max(8000).optional(),
  locale: z.enum(["pt-BR", "en"]).optional().default("en"),
  message: z.string().optional(),
  messages: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().max(12000),
      }),
    )
    .max(100)
    .optional(),
  mcpServers: z.array(McpServerSchema).max(40).optional(),
  requestId: z.string().min(1).max(120).optional(),
  llmConfig: z.object({ provider: z.string() }).passthrough().optional(),
});

type ChatRequestBody = z.infer<typeof ChatRequestBodySchema>;

type ExecutableTool = {
  displayName: string;
  functionName: string;
  server: McpServerConfig;
  toolDescription?: string;
  inputSchema: {
    type: "object";
    properties?: Record<string, object>;
    required?: string[];
  };
};

export async function POST(request: Request) {
  const rejected = rejectUnsafeApiRequest(request);
  if (rejected) return rejected;

  let rawBody: unknown;

  try {
    rawBody = await request.json();
  } catch {
    return streamSingleEvent(
      { type: "error", message: "Request body must be valid JSON." },
      400,
    );
  }

  const parsed = ChatRequestBodySchema.safeParse(rawBody);
  if (!parsed.success) {
    return streamSingleEvent(
      {
        type: "error",
        message: parsed.error.issues[0]?.message ?? "Validation error.",
      },
      400,
    );
  }

  const body = parsed.data as ChatRequestBody;

  if (!body.llmConfig) {
    return streamMockResponse(body);
  }

  return streamWithAISDK(body);
}

async function streamWithAISDK(body: ChatRequestBody) {
  const userPrompt = body.message?.trim();

  if (!userPrompt) {
    return streamSingleEvent(
      { type: "error", message: "Message cannot be empty." },
      400,
    );
  }

  const encoder = new TextEncoder();
  const assistantId = `assistant-${crypto.randomUUID()}`;

  const stream = new ReadableStream({
    async start(controller) {
      function enqueue(event: ChatStreamEvent) {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
      }

      try {
        enqueue({ type: "message_start", id: assistantId, requestId: body.requestId });

        let hasText = false;
        let finalUsage: TokenUsage | undefined;
        const resolvedServers = await resolveLiveMcpServers(body.mcpServers ?? []);

        const result = streamText({
          model: getModel(body.llmConfig as LLMConfig),
          ...buildConversation(
            userPrompt,
            body.customPrompt,
            body.messages ?? [],
            resolvedServers,
          ),
          stopWhen: isStepCount(6),
          toolChoice: "auto",
          tools: buildAiSdkTools(resolvedServers, body.requestId, enqueue),
        });

        for await (const part of result.stream) {
          switch (part.type) {
            case "text-delta":
              if (!part.text) break;
              hasText = true;
              enqueue({
                type: "message_delta",
                id: assistantId,
                requestId: body.requestId,
                delta: part.text,
              });
              break;
            case "finish":
              finalUsage = mapUsage(part.totalUsage);
              break;
            case "error":
              enqueue({
                type: "error",
                message: extractErrorMessage(part.error),
              });
              controller.close();
              return;
          }
        }

        if (!hasText) {
          enqueue({
            type: "error",
            message: "LLM returned no text content after tool cycles.",
          });
          controller.close();
          return;
        }

        enqueue({
          type: "message_end",
          id: assistantId,
          requestId: body.requestId,
          usage: finalUsage ?? mapUsage(await result.usage),
        });
      } catch (error) {
        enqueue({
          type: "error",
          message: extractErrorMessage(error),
        });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}

function buildConversation(
  userPrompt: string,
  customPrompt: string | undefined,
  messages: Array<Pick<Message, "content" | "role">>,
  mcpServers: McpServerConfig[],
): { instructions: string; messages: ModelMessage[] } {
  const instructions = buildInstructions(customPrompt, mcpServers);

  const history: ModelMessage[] = messages
    .filter((message) => message.role === "user" || message.role === "assistant")
    .map((message) => ({
      role: message.role as "user" | "assistant",
      content: message.content,
    }));

  if (
    history.length === 0 ||
    history[history.length - 1]?.role !== "user" ||
    (history[history.length - 1] as { role: string; content: unknown }).content !== userPrompt
  ) {
    history.push({ role: "user", content: userPrompt });
  }

  return { instructions, messages: history };
}

function buildAiSdkTools(
  mcpServers: McpServerConfig[],
  requestId: string | undefined,
  emitEvent: (event: ChatStreamEvent) => void,
): ToolSet {
  const contextualServers = mcpServers.filter((server) => server.connectionStatus === "connected");
  const executableTools = buildExecutableTools(contextualServers);

  return Object.fromEntries(
    executableTools.map((executableTool) => [
      executableTool.functionName,
      tool({
        description: [
          `MCP tool ${executableTool.displayName} on server ${executableTool.server.name}.`,
          executableTool.toolDescription,
        ]
          .filter(Boolean)
          .join(" "),
        inputSchema: jsonSchema(
          executableTool.inputSchema as Parameters<typeof jsonSchema>[0],
        ),
        execute: async (input) => {
          const toolEventId = `tool-${crypto.randomUUID()}`;
          const args =
            input && typeof input === "object" && !Array.isArray(input)
              ? (input as Record<string, unknown>)
              : {};
          const argsText = JSON.stringify(args);

          emitEvent({
            type: "tool_start",
            id: toolEventId,
            requestId,
            tool: executableTool.displayName,
            title: `Running ${executableTool.displayName}`,
            argsText,
            reason: `Server ${executableTool.server.name}. Args: ${truncate(argsText || "{}", 180)}`,
          });

          try {
            const mcpResult = await executeMcpTool(
              executableTool.server,
              executableTool.displayName,
              args,
            );
            const resultText = extractToolResultText(mcpResult);
            const status = resultIndicatesError(mcpResult) ? "error" : "success";

            emitEvent({
              type: "tool_end",
              id: toolEventId,
              requestId,
              status,
              summary: truncate(resultText, 15000),
            });

            return buildToolConversationContent(mcpResult);
          } catch (error) {
            const errorMessage = extractErrorMessage(error);

            emitEvent({
              type: "tool_end",
              id: toolEventId,
              requestId,
              status: "error",
              summary: truncate(errorMessage, 2000),
            });

            return `Tool ${executableTool.displayName} failed: ${errorMessage}`;
          }
        },
      }),
    ]),
  );
}

function mapUsage(usage: {
  inputTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
} | null | undefined): TokenUsage | undefined {
  if (!usage) return undefined;

  const mapped = {
    inputTokens: usage.inputTokens,
    outputTokens: usage.outputTokens,
    totalTokens: usage.totalTokens,
  };

  return Object.values(mapped).some((value) => typeof value === "number") ? mapped : undefined;
}

function streamMockResponse(body: ChatRequestBody) {
  const { locale = "en", message, mcpServers = [], requestId } = body;
  const encoder = new TextEncoder();
  const assistantId = `assistant-${Date.now()}`;
  const userPrompt = message?.trim() || "Empty message";
  const preferredServer = mcpServers[0];

  const responseText = buildMockResponseText(locale, userPrompt, preferredServer);

  const stream = new ReadableStream({
    async start(controller) {
      function enqueue(event: ChatStreamEvent) {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
      }

      enqueue({ type: "message_start", id: assistantId, requestId });
      await sleep(300);

      for (const chunk of chunkText(responseText, 28)) {
        enqueue({ type: "message_delta", id: assistantId, requestId, delta: chunk });
        await sleep(60);
      }

      enqueue({ type: "message_end", id: assistantId, requestId });
      controller.close();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}

function buildMockResponseText(
  locale: AppLocale,
  userPrompt: string,
  preferredServer?: Pick<McpServerConfig, "name" | "tools">,
) {
  if (locale === "pt-BR") {
    return [
      "### Modo Demo Ativo",
      "",
      `Sua mensagem: **\"${userPrompt}\"**`,
      "",
      preferredServer
        ? `O servidor MCP **${preferredServer.name}** está conectado com **${preferredServer.tools.length}** ferramentas disponíveis.`
        : "Nenhum servidor MCP conectado ainda.",
      "",
      "---",
      "Para habilitar respostas reais de IA, adicione um provedor LLM na barra lateral de configurações.",
    ].join("\n");
  }

  return [
    "### Demo Mode Active",
    "",
    `Your message: **\"${userPrompt}\"**`,
    "",
    preferredServer
      ? `MCP server **${preferredServer.name}** is connected with **${preferredServer.tools.length}** available tools.`
      : "No MCP server connected yet.",
    "",
    "---",
    "To enable real AI responses, add an LLM provider in the settings sidebar.",
  ].join("\n");
}

function streamSingleEvent(event: ChatStreamEvent, status = 200) {
  return new Response(`data: ${JSON.stringify(event)}\n\n`, {
    status,
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}

function buildExecutableTools(mcpServers: McpServerConfig[]): ExecutableTool[] {
  return mcpServers.flatMap((server) =>
    getApprovedTools(server).map((toolDefinition) => ({
      displayName: toolDefinition.name,
      functionName: toolFunctionName(server.id, toolDefinition.name),
      inputSchema:
        toolDefinition.inputSchema ?? {
          type: "object" as const,
          properties: {},
          required: [],
        },
      server,
      toolDescription: toolDefinition.description,
    })),
  );
}

function chunkText(content: string, size: number) {
  const chunks: string[] = [];
  for (let index = 0; index < content.length; index += size) {
    chunks.push(content.slice(index, index + size));
  }
  return chunks;
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

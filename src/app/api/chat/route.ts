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
import { fail, readRequest } from "@/lib/api-route";
import { prepareAttachments } from "@/lib/attachments";
import {
  buildToolConversationContent,
  extractErrorMessage,
  extractToolResultText,
  resolveLiveMcpServers,
  resultIndicatesError,
  truncate,
} from "@/lib/chat-tools";
import { CHART_INSTRUCTION, tableHint, trimOldCharts, wantsChart } from "@/lib/chart-reply";
import { executeMcpTool } from "@/lib/mcp-client";
import { redactSecrets } from "@/lib/redact";
import { trimHistory } from "@/lib/history";
import { slimToolOutputs } from "@/lib/tool-outputs";
import { allServers, askedApprovals, getModel as findModel, listPolicies, setToolPolicy, stillRunnable, toolBinding, toolDecision, usedApprovals } from "@/lib/store";
import { buildInstructions } from "@/lib/system-prompt";
import { alwaysAllowedCalls, claimApprovals, toolFingerprint, toolFunctionName, withoutDisabledTools } from "@/lib/tool-policy";
import type { McpServerConfig } from "@/types/mcp";

// New on every run: an approval signed by a previous process is not accepted.
const approvalSecret = randomBytes(32).toString("hex");

const BodySchema = z.object({
  customPrompt: z.string().max(100_000).optional(),
  // The language of the app, which picks the language of the default prompt.
  locale: z.enum(["en", "pt-BR"]).optional().default("en"),
  // Only ids: which model and servers, never their configuration, keys or policies.
  modelId: z.string().max(80),
  serverIds: z.array(z.string().max(80)).max(40).optional().default([]),
  messages: z.array(z.object({ role: z.enum(["user", "assistant"]) }).passthrough()).min(1).max(2000),
});

// Why an approved call did not run, in the language of the app.
const REFUSED = {
  en: {
    unreachable: "The tool did not run: its MCP server did not answer, or the tool was turned off. Check the server and ask again.",
    stale: "This approval was already used, or the MCP server changed since it was asked. Ask again.",
  },
  "pt-BR": {
    unreachable: "A ferramenta não foi executada: o servidor MCP não respondeu ou a ferramenta foi desativada. Verifique o servidor e peça de novo.",
    stale: "Essa aprovação já foi usada ou o servidor MCP mudou depois do pedido. Peça de novo.",
  },
};

export async function POST(request: Request) {
  const { data, response } = await readRequest(request, BodySchema);
  if (response) return response;

  const model = findModel(data.modelId);
  if (!model) return fail("This model is no longer configured. Add it again.", 409);
  const messages = data.messages as unknown as UIMessage[];

  try {
    // Disabled tools leave here, so they are neither offered, named in the instructions nor executed.
    const servers = withoutDisabledTools(await resolveLiveMcpServers(data.serverIds), listPolicies());
    // Filled once the approvals are claimed, and read by a tool when it actually runs.
    const always = new Set<string>();
    const { tools, toolApproval, bindings } = buildTools(servers, always);
    const startedAt = Date.now();
    const runId = crypto.randomUUID();
    let step = 0;
    let started = false;

    const history = trimHistory(slimToolOutputs(trimOldCharts(messages)));
    const modelMessages = await convertToModelMessages(await prepareAttachments(history.messages, model.config.provider), {
      tools,
      ignoreIncompleteToolCalls: true,
    });
    // Right before the call that would run the approved tools, on the very messages it receives.
    let unreachable = false;
    const unchanged = (approvalId: string, name: string) => {
      if (!bindings[name]) unreachable = true;
      return Boolean(bindings[name]) && askedApprovals().get(approvalId) === bindings[name];
    };
    if (!claimApprovals(modelMessages, usedApprovals(), unchanged)) {
      return fail(REFUSED[data.locale][unreachable ? "unreachable" : "stale"], 409);
    }
    for (const id of alwaysAllowedCalls(modelMessages)) always.add(id);

    const result = streamText({
      model: getModel(model.config),
      // The chart and table formats are only explained to a conversation that is about one.
      instructions: [buildInstructions(data.customPrompt, data.locale), wantsChart(messages) && CHART_INSTRUCTION, tableHint(messages), history.dropped && "Earlier messages of this conversation were left out to fit."]
        .filter(Boolean)
        .join("\n\n"),
      messages: modelMessages,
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
        onError: (error) => redactSecrets(describeError(error), model.config),
        // Usage goes out step by step, so a reply stopped halfway keeps the calls that finished.
        messageMetadata: ({ part }) => {
          if (part.type === "tool-approval-request") askedApprovals().set(part.approvalId, bindings[part.toolCall.toolName]);
          if (part.type === "start") return { runs: { [runId]: { at: startedAt, model: model.name } } };
          if (!started && (part.type === "text-delta" || part.type === "reasoning-delta" || part.type === "tool-input-start" || part.type === "tool-call")) {
            started = true;
            return { runs: { [runId]: { firstTokenMs: Date.now() - startedAt } } };
          }
          if (part.type === "finish-step") {
            const { inputTokens, outputTokens, totalTokens } = part.usage;
            return { runs: { [runId]: { steps: { [step++]: { inputTokens, outputTokens, totalTokens } } } } };
          }
          if (part.type === "finish") return { runs: { [runId]: { finished: true, durationMs: Date.now() - startedAt } } };
          return undefined;
        },
      }),
    });
  } catch (error) {
    return fail(redactSecrets(describeError(error), model.config), 500);
  }
}

function describeError(error: unknown) {
  const message = extractErrorMessage(error);
  // What the SDK says when an approved tool was turned off while it waited.
  return /tool result is missing/i.test(message)
    ? "A tool was turned off while it was waiting for approval. Ask again in a new chat."
    : message;
}

/** `$schema` says which dialect the schema is written in, which the model has no use for. */
function modelSchema(schema: unknown) {
  if (!schema || typeof schema !== "object") return { type: "object", properties: {} };
  const rest = { ...(schema as Record<string, unknown>) };
  delete rest.$schema;
  return rest;
}

function buildTools(servers: McpServerConfig[], always: Set<string>) {
  const tools: ToolSet = {};
  const toolApproval: Record<string, "user-approval" | "not-applicable"> = {};
  // Where each call would go and what the tool says it does. An approval only holds while this is the same.
  const bindings: Record<string, string> = {};

  for (const server of servers) {
    for (const definition of server.tools) {
      const decision = toolDecision(server.id, definition.name);
      if (decision === "disabled") continue;

      const name = toolFunctionName(server, definition.name, allServers());
      // A server that lists a name twice: the first one is the one the rules were given to.
      if (tools[name]) continue;
      const binding = toolBinding(server, definition);
      bindings[name] = binding;
      toolApproval[name] = decision === "allow" ? "not-applicable" : "user-approval";
      tools[name] = tool({
        // The function name already carries the server and the tool, so only the server's label is added.
        description: [`[${server.name}]`, definition.description].filter(Boolean).join(" "),
        inputSchema: jsonSchema(modelSchema(definition.inputSchema) as Parameters<typeof jsonSchema>[0]),
        execute: async (input, { abortSignal, toolCallId }) => {
          const startedAt = Date.now();
          const args = input && typeof input === "object" ? (input as Record<string, unknown>) : {};
          try {
            const runnable = () => {
              const found = stillRunnable(server.id, definition.name, binding, decision === "allow");
              if (!found) throw new Error("The server or the permission changed during this reply, so it did not run. Ask again.");
              return found;
            };
            const current = runnable();
            // Only here: the approval was verified and the tool is still there, on and the same. A refused one saves nothing.
            if (always.has(toolCallId)) setToolPolicy(server.id, definition.name, { policy: "allow", fingerprint: toolFingerprint(definition) });
            const result = await executeMcpTool(current, definition.name, args, "chat", abortSignal, runnable);
            return {
              text: truncate(extractToolResultText(result), 100_000),
              forModel: buildToolConversationContent(result),
              isError: resultIndicatesError(result),
              durationMs: Date.now() - startedAt,
              raw: JSON.stringify(result).length > 500_000 ? { note: "Result too large to show whole." } : result,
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

  return { tools, toolApproval, bindings };
}

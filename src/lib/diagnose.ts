/**
 * Runs a connection one stage at a time and says where it stops. It changes no configuration, opens
 * its own connection beside any in use and never runs an MCP tool.
 */
import { APICallError, generateText, streamText, tool } from "ai";
import { z } from "zod";

import type { LLMConfig } from "@/types/llm-config";
import type { McpServerConfig } from "@/types/mcp";

import { getModel } from "./ai-provider.ts";
import { createConnectedClient, isAuthFailure } from "./mcp-client.ts";
import { listAllPages } from "./mcp-content.ts";
import { redactSecrets } from "./redact.ts";
import { secretsInTarget } from "./secrets.ts";

export type StepStatus = "passed" | "failed" | "warning" | "skipped";
export type Step = { id: string; status: StepStatus; ms?: number; detail?: string; cause?: string };
export type Report = { steps: Step[]; overall: "passed" | "warning" | "failed"; ms: number };
export type Limits = { step: number; total: number };

const SLOW_MS = 10_000;
const STDIO_LIMITS: Limits = { step: 180_000, total: 200_000 };
const LIMITS: Limits = { step: 30_000, total: 90_000 };

const CAUSES: [RegExp, string][] = [
  [/timed? ?out|timeout|aborted/i, "diag.cause.timeout"],
  [/certificate|self[- ]signed|CERT_|SSL/i, "diag.cause.certificate"],
  [/ENOENT|not recognized as|command not found/i, "diag.cause.command"],
  [/ECONNREFUSED|ENOTFOUND|EAI_AGAIN|ECONNRESET|fetch failed|Cannot connect/i, "diag.cause.unreachable"],
  [/401|403|unauthori[sz]ed|invalid.{0,10}(api.?key|token)|incorrect api key/i, "diag.cause.auth"],
  [/404|DeploymentNotFound|model.{0,40}(not found|does not exist)/i, "diag.cause.notFound"],
  [/429|rate.?limit|quota/i, "diag.cause.rateLimit"],
];

/** Only for errors that are recognized: anything else is shown as it came, with no guess. */
export function probableCause(error: unknown) {
  const status = APICallError.isInstance(error) ? error.statusCode : undefined;
  const text = `${status ?? ""} ${error instanceof Error ? `${error.message} ${(error.cause as Error | undefined)?.message ?? ""}` : String(error)}`;
  return CAUSES.find(([pattern]) => pattern.test(text))?.[1];
}

const messageOf = (error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  const cause = error instanceof Error ? (error.cause as Error | undefined)?.message : undefined;
  return (cause && !message.includes(cause) ? `${message}: ${cause}` : message).slice(0, 2000);
};

/** Keeps the steps in order; once one fails, those that depend on it are left as not applicable. */
function recorder(limits: Limits, hide: (text: string) => string) {
  const startedAt = Date.now();
  const steps: Step[] = [];

  function add(id: string, status: StepStatus, extra: Omit<Step, "id" | "status"> = {}) {
    steps.push({ id, status, ...extra, ...(extra.detail ? { detail: hide(extra.detail) } : {}) });
  }

  async function timed<T>(action: (signal: AbortSignal) => Promise<T>) {
    const left = Math.max(1, Math.min(limits.step, limits.total - (Date.now() - startedAt)));
    const signal = AbortSignal.timeout(left);
    const began = Date.now();
    let onAbort = () => {};
    const expired = new Promise<never>((_, reject) => {
      onAbort = () => reject(new Error(`Timed out after ${left} ms.`));
      signal.addEventListener("abort", onAbort, { once: true });
    });
    // The timeout signal alone does not keep the process waiting for it.
    const alive = setTimeout(() => {}, left + 100);
    try {
      const value = await Promise.race([action(signal), expired]);
      return { value, ms: Date.now() - began };
    } catch (error) {
      throw Object.assign(signal.aborted ? new Error(`Timed out after ${left} ms.`) : (error as Error), { ms: Date.now() - began });
    } finally {
      clearTimeout(alive);
      signal.removeEventListener("abort", onAbort);
    }
  }

  const fail = (id: string, error: unknown, status: StepStatus = "failed") =>
    add(id, status, { ms: (error as { ms?: number }).ms, detail: messageOf(error), cause: probableCause(error) });

  function report(ids: string[]): Report {
    const ordered = ids.map((id) => steps.find((step) => step.id === id) ?? { id, status: "skipped" as const });
    const has = (status: StepStatus) => ordered.some((step) => step.status === status);
    return { steps: ordered, overall: has("failed") ? "failed" : has("warning") ? "warning" : "passed", ms: Date.now() - startedAt };
  }

  return { add, timed, fail, report };
}

const webAddress = (value: string) => {
  try {
    return /^https?:$/.test(new URL(value).protocol);
  } catch {
    return false;
  }
};

const MODEL_STEPS = ["configuration", "endpoint", "auth", "model", "streaming", "tools", "latency"];

export async function diagnoseModel(config: LLMConfig, limits: Limits = LIMITS): Promise<Report> {
  const run = recorder(limits, (text) => redactSecrets(text, config));
  const address = "endpoint" in config ? config.endpoint : "baseUrl" in config ? config.baseUrl : undefined;
  if (address !== undefined && !webAddress(address)) {
    run.add("configuration", "failed", { detail: `"${address}" is not an http or https address.` });
    return run.report(MODEL_STEPS);
  }
  run.add("configuration", "passed", { detail: [config.provider, address].filter(Boolean).join(" · ") });

  const model = getModel(config);
  const ask = { model, maxRetries: 0, maxOutputTokens: 256 };
  let latency: number;
  try {
    const { ms } = await run.timed((abortSignal) => generateText({ ...ask, prompt: 'Say "ok".', abortSignal }));
    latency = ms;
    run.add("endpoint", "passed");
    run.add("auth", "passed");
    run.add("model", "passed", { ms });
  } catch (error) {
    // The status tells how far the request got.
    const status = APICallError.isInstance(error) ? error.statusCode : undefined;
    const stage = status === 401 || status === 403 ? "auth" : status === undefined ? "endpoint" : "model";
    for (const id of MODEL_STEPS.slice(1, MODEL_STEPS.indexOf(stage))) run.add(id, "passed");
    run.fail(stage, error);
    return run.report(MODEL_STEPS);
  }

  try {
    const { value, ms } = await run.timed(async (abortSignal) => {
      const began = Date.now();
      const result = streamText({ ...ask, prompt: 'Say "ok".', abortSignal, onError: () => {} });
      let first: number | undefined;
      for await (const part of result.stream) {
        if (part.type === "error") throw part.error;
        if (part.type === "text-delta" || part.type === "reasoning-delta") first ??= Date.now() - began;
      }
      return first;
    });
    run.add("streaming", value === undefined ? "warning" : "passed", { ms, detail: value === undefined ? "No text arrived in the stream." : `First text after ${value} ms.` });
  } catch (error) {
    run.fail("streaming", error);
  }

  try {
    const { value, ms } = await run.timed((abortSignal) =>
      generateText({
        ...ask,
        prompt: "Call the ping tool.",
        // No execute: the call is only looked at.
        tools: { ping: tool({ description: "Checks that tools can be called.", inputSchema: z.object({}) }) },
        toolChoice: "required",
        abortSignal,
      }),
    );
    run.add("tools", value.toolCalls.length ? "passed" : "warning", { ms, ...(value.toolCalls.length ? {} : { detail: "The model answered without calling the tool." }) });
  } catch (error) {
    // The chat works without tools, so this does not fail the model.
    run.fail("tools", error, "warning");
  }

  run.add("latency", latency > SLOW_MS ? "warning" : "passed", { ms: latency });
  return run.report(MODEL_STEPS);
}

const SERVER_STEPS = ["configuration", "connection", "auth", "handshake", "capabilities", "tools", "resources", "prompts", "latency", "shutdown"];

export async function diagnoseServer(server: McpServerConfig, limits?: Limits): Promise<Report> {
  const stdio = server.transport === "stdio";
  const secrets = [
    ...Object.values(server.env ?? {}),
    ...Object.values(server.headers ?? {}),
    server.oauth?.accessToken,
    server.oauth?.refreshToken,
    server.oauth?.clientSecret,
    ...secretsInTarget(server),
  ].filter((value): value is string => Boolean(value) && value!.length >= 4);
  const run = recorder(limits ?? (stdio ? STDIO_LIMITS : LIMITS), (text) => secrets.reduce((all, secret) => all.replaceAll(secret, "***"), text));

  if (stdio ? !server.command?.trim() : !webAddress(server.url ?? "")) {
    run.add("configuration", "failed", { detail: stdio ? "No command to run." : "The address is not http or https." });
    return run.report(SERVER_STEPS);
  }
  run.add("configuration", "passed", { detail: server.transport });

  // A renewal would replace the stored tokens, so the diagnosis only uses the one there is.
  const copy = server.oauth ? { ...server, oauth: { ...server.oauth, refreshToken: undefined, expiresAt: undefined } } : server;

  let connection: Awaited<ReturnType<typeof createConnectedClient>>;
  let opening: ReturnType<typeof createConnectedClient> | undefined;
  try {
    const opened = await run.timed(() => (opening = createConnectedClient(copy, "test")));
    connection = opened.value;
    const info = connection.client.getServerVersion();
    run.add("connection", "passed", { ms: opened.ms });
    run.add("auth", server.authMode === "oauth" || Object.keys(server.headers ?? {}).length ? "passed" : "skipped");
    run.add("handshake", "passed", { detail: [`MCP ${connection.protocolVersion ?? "?"}`, info && `${info.name} ${info.version}`].filter(Boolean).join(" · ") });
  } catch (error) {
    // A connection that opens after the limit must not be left running.
    void opening?.then((late) => late.close()).catch(() => undefined);
    if (isAuthFailure(error)) {
      run.add("connection", "passed");
      run.fail("auth", error);
    } else {
      // A protocol answer means the server was reached and the handshake is what failed.
      // -32000 is a dropped connection and -32001 a timeout: neither means the server answered.
      const reached = /MCP error(?! -3200[01])|protocol version/i.test(messageOf(error));
      if (reached) run.add("connection", "passed");
      run.fail(reached ? "handshake" : "connection", error);
    }
    return run.report(SERVER_STEPS);
  }

  const { client } = connection;
  const capabilities = client.getServerCapabilities() ?? {};
  run.add("capabilities", "passed", { detail: Object.keys(capabilities).join(", ") || "none" });

  type Page = { items: unknown[]; nextCursor?: string };
  const lists: [string, unknown, (cursor: string | undefined, signal: AbortSignal) => Promise<Page>][] = [
    ["tools", capabilities.tools, async (cursor, signal) => {
      const page = await client.listTools({ cursor }, { signal });
      return { items: page.tools, nextCursor: page.nextCursor };
    }],
    ["resources", capabilities.resources, async (cursor, signal) => {
      const page = await client.listResources({ cursor }, { signal });
      return { items: page.resources, nextCursor: page.nextCursor };
    }],
    ["prompts", capabilities.prompts, async (cursor, signal) => {
      const page = await client.listPrompts({ cursor }, { signal });
      return { items: page.prompts, nextCursor: page.nextCursor };
    }],
  ];
  for (const [id, offered, page] of lists) {
    if (!offered) continue;
    try {
      const { value, ms } = await run.timed((signal) => listAllPages((cursor) => page(cursor, signal)));
      run.add(id, "passed", { ms, detail: `${value.length}` });
    } catch (error) {
      run.fail(id, error);
    }
  }

  try {
    const { ms } = await run.timed((signal) => client.ping({ signal }));
    run.add("latency", ms > SLOW_MS ? "warning" : "passed", { ms });
  } catch (error) {
    run.fail("latency", error, "warning");
  }

  try {
    const { ms } = await run.timed(() => connection.close());
    run.add("shutdown", "passed", { ms });
  } catch (error) {
    run.fail("shutdown", error, "warning");
  }
  return run.report(SERVER_STEPS);
}

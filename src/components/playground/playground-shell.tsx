"use client";

import { AssistantChatTransport, useChatRuntime } from "@assistant-ui/ai-sdk";
import {
  AssistantRuntimeProvider,
  CompositeAttachmentAdapter,
  SimpleImageAttachmentAdapter,
  SimpleTextAttachmentAdapter,
  WebSpeechDictationAdapter,
} from "@assistant-ui/react";
import { lastAssistantMessageIsCompleteWithApprovalResponses } from "ai";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";

import { LlmConfigSection } from "@/components/chat/llm-config-section";
import { SystemPromptSection, type SystemPrompt } from "@/components/chat/system-prompt-section";
import { useAppPreferences } from "@/components/providers/app-preferences-provider";
import { useTheme } from "@/components/providers/theme-provider";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Activity, Boxes, Cable, ChevronDown, MessageSquarePlus, Settings, Sparkles, Wrench, X } from "@/components/ui/icons";
import { useMcpServers } from "@/hooks/use-mcp-servers";
import { apiFetch } from "@/lib/api-client";
import { migrateLocalJsonToSession, SESSION_LLM_CONFIG_KEY, writeSessionJson } from "@/lib/client-storage";
import { policyKey, toolFingerprint, toolFunctionName, type ToolPolicies, type ToolPolicy } from "@/lib/tool-policy";
import { cn } from "@/lib/utils";
import { LEGACY_LLM_CONFIG_STORAGE_KEY, type LLMConfig } from "@/types/llm-config";
import type { McpDiscoveredTool, McpServerConfig } from "@/types/mcp";

import { Inspector } from "./inspector";
import { McpPanel, statusColor } from "./mcp-panel";
import { Thread } from "./thread";
import { ToolContext } from "./tool-card";
import type { ToolRef } from "./types";

const POLICY_KEY = "mcp-hub-tool-policies";
const PROMPT_KEY = "ai-chat-custom-prompt";
/** What the next request carries. The transport is created once and reads it when sending. */
function createRequestStore() {
  let body: Record<string, unknown> = {};
  let toolPolicies: ToolPolicies = {};
  return {
    setBody: (next: Record<string, unknown>) => void (body = next),
    setPolicies: (next: ToolPolicies) => void (toolPolicies = next),
    policies: () => toolPolicies,
    read: () => ({ ...body, toolPolicies }),
  };
}

type Panel = "mcp" | "models" | "settings" | null;

function readJson<T>(key: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null") as T | null;
  } catch {
    return null;
  }
}

export function PlaygroundShell() {
  const { locale, setLocale, t } = useAppPreferences();
  const { theme, setTheme } = useTheme();
  const mcp = useMcpServers();
  const [panel, setPanel] = useState<Panel>(null);
  const [inspecting, setInspecting] = useState(false);
  const [llmConfig, setLlmConfig] = useState<LLMConfig | null>(null);
  const [policies, setPolicies] = useState<ToolPolicies>({});
  const [prompts, setPrompts] = useState<SystemPrompt[]>([]);
  const [activePromptId, setActivePromptId] = useState<string | null>(null);
  const [isLoaded, setIsLoaded] = useState(false);

  // Browser storage is only available after mount, so this state cannot start filled.
  useEffect(() => {
    try {
      setLlmConfig(migrateLocalJsonToSession<LLMConfig>(LEGACY_LLM_CONFIG_STORAGE_KEY, SESSION_LLM_CONFIG_KEY) ?? null);
      setPolicies(readJson<ToolPolicies>(POLICY_KEY) ?? {});
      const stored = readJson<{ prompts?: SystemPrompt[]; activeId?: string | null }>(PROMPT_KEY);
      setPrompts(stored?.prompts ?? []);
      setActivePromptId(stored?.activeId ?? null);
    } catch {
      // Corrupted config: the user sets it up again.
    } finally {
      setIsLoaded(true);
    }
  }, []);

  const changeModel = useCallback((config: LLMConfig | null) => {
    setLlmConfig(config);
    writeSessionJson(SESSION_LLM_CONFIG_KEY, config);
  }, []);

  const [store] = useState(createRequestStore);

  const savePolicy = useCallback((server: McpServerConfig, tool: McpDiscoveredTool, policy: ToolPolicy) => {
    const next = { ...store.policies(), [policyKey(server.id, tool.name)]: { policy, fingerprint: toolFingerprint(tool) } };
    // Updated at once: an approval sent right after this click must already carry it.
    store.setPolicies(next);
    localStorage.setItem(POLICY_KEY, JSON.stringify(next));
    setPolicies(next);
  }, [store]);

  useEffect(() => {
    store.setPolicies(policies);
    store.setBody({
      llmConfig,
      mcpServers: mcp.mcpServers,
      customPrompt: prompts.find((prompt) => prompt.id === activePromptId)?.content || undefined,
    });
  }, [activePromptId, llmConfig, mcp.mcpServers, policies, prompts, store]);

  const [transport] = useState(
    () =>
      new AssistantChatTransport({
        api: "/api/chat/ui",
        fetch: ((input: RequestInfo | URL, init?: RequestInit) => apiFetch(String(input), init)) as typeof fetch,
        body: store.read,
      }),
  );
  const [adapters] = useState(() => ({
    attachments: new CompositeAttachmentAdapter([new SimpleImageAttachmentAdapter(), new SimpleTextAttachmentAdapter()]),
    dictation:
      typeof window !== "undefined" && WebSpeechDictationAdapter.isSupported() ? new WebSpeechDictationAdapter() : undefined,
  }));
  const runtime = useChatRuntime({
    transport,
    adapters,
    sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithApprovalResponses,
  });

  const tools = useMemo(
    () =>
      new Map<string, ToolRef>(
        mcp.mcpServers.flatMap((server) =>
          server.tools.map((tool) => [toolFunctionName(server.id, tool.name), { server, tool }] as const),
        ),
      ),
    [mcp.mcpServers],
  );
  const toolContext = useMemo(
    () => ({
      lookup: (name: string) => tools.get(name),
      alwaysAllow: (ref: ToolRef) => savePolicy(ref.server, ref.tool, "allow"),
    }),
    [savePolicy, tools],
  );

  function savePrompts(next: SystemPrompt[], activeId: string | null) {
    setPrompts(next);
    setActivePromptId(activeId);
    localStorage.setItem(PROMPT_KEY, JSON.stringify({ prompts: next, activeId }));
  }

  const enabled = mcp.mcpServers.filter((server) => server.enabled);
  const connected = enabled.filter((server) => server.connectionStatus === "connected");
  const toolCount = connected.reduce((total, server) => total + server.tools.length, 0);
  const pill = "inline-flex h-8 items-center gap-1.5 rounded-full border border-border bg-card px-3 text-xs hover:bg-muted";

  const railButton = (id: Exclude<Panel, null>, label: string, icon: ReactNode) => (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={panel === id}
      onClick={() => setPanel((current) => (current === id ? null : id))}
      className={cn("inline-flex size-10 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground", panel === id && "bg-muted text-foreground")}
    >
      {icon}
    </button>
  );

  return (
    <AssistantRuntimeProvider runtime={runtime}>
      <ToolContext.Provider value={toolContext}>
        <div className="flex h-[100dvh] overflow-hidden bg-background text-foreground">
          <nav className="flex w-14 shrink-0 flex-col items-center gap-1 border-r border-border bg-card py-2">
            <button
              type="button"
              aria-label={t("play.newChat")}
              title={t("play.newChat")}
              onClick={() => runtime.thread.reset()}
              className="inline-flex size-10 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <MessageSquarePlus className="size-5" />
            </button>
            {railButton("mcp", t("play.mcp"), <Cable className="size-5" />)}
            {railButton("models", t("play.models"), <Sparkles className="size-5" />)}
            <span className="flex-1" />
            {railButton("settings", t("play.settings"), <Settings className="size-5" />)}
          </nav>

          {panel && (
            <aside className="app-scroll w-80 shrink-0 overflow-y-auto border-r border-border bg-card p-3">
              <PanelHeader title={t(panel === "mcp" ? "play.mcp" : panel === "models" ? "play.models" : "play.settings")} onClose={() => setPanel(null)} />
              {panel === "mcp" && (
                <McpPanel
                  mcp={mcp}
                  policies={policies}
                  onPolicy={savePolicy}
                  onInsertText={(text) => runtime.thread.composer.setText(text)}
                />
              )}
              {panel === "models" && (
                <LlmConfigSection value={llmConfig} onChange={changeModel} usageTotals={{}} usageState="idle" />
              )}
              {panel === "settings" && (
                <div className="space-y-3 text-sm">
                  <label className="flex items-center justify-between gap-2">
                    {t("theme.label")}
                    <select value={theme} onChange={(event) => setTheme(event.target.value as typeof theme)} className="rounded-md border border-border bg-card px-2 py-1">
                      <option value="light">{t("theme.light")}</option>
                      <option value="dark">{t("theme.dark")}</option>
                      <option value="system">{t("theme.system")}</option>
                    </select>
                  </label>
                  <label className="flex items-center justify-between gap-2">
                    {t("language.label")}
                    <select value={locale} onChange={(event) => setLocale(event.target.value as typeof locale)} className="rounded-md border border-border bg-card px-2 py-1">
                      <option value="pt-BR">{t("language.pt")}</option>
                      <option value="en">{t("language.en")}</option>
                    </select>
                  </label>
                  <SystemPromptSection
                    prompts={prompts}
                    activePromptId={activePromptId}
                    onAdd={(prompt) => savePrompts([...prompts, prompt], prompt.id)}
                    onEdit={(prompt) => savePrompts(prompts.map((item) => (item.id === prompt.id ? prompt : item)), activePromptId ?? prompt.id)}
                    onDelete={(id) => savePrompts(prompts.filter((item) => item.id !== id), activePromptId === id ? null : activePromptId)}
                    onSelect={(id) => savePrompts(prompts, id)}
                  />
                  <Link href="/chat" className="block text-xs underline">
                    {t("play.classic")}
                  </Link>
                </div>
              )}
            </aside>
          )}

          <main className="flex min-w-0 flex-1">
            <Thread
              disabled={isLoaded && !llmConfig}
              header={
                <>
                  <button type="button" className={pill} onClick={() => setPanel("models")}>
                    <Sparkles className="size-4" />
                    {llmConfig ? modelName(llmConfig) : t("play.noModel")}
                  </button>
                  <DropdownMenu>
                    <DropdownMenuTrigger className={pill}>
                      <Boxes className="size-4" />
                      MCP {connected.length}/{mcp.mcpServers.length}
                      <ChevronDown className="size-3" />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start" className="min-w-56">
                      {mcp.mcpServers.length === 0 && <p className="px-2 py-1 text-xs">{t("play.noServers")}</p>}
                      {mcp.mcpServers.map((server) => (
                        <DropdownMenuCheckboxItem
                          key={server.id}
                          checked={server.enabled}
                          onSelect={(event) => event.preventDefault()}
                          onCheckedChange={() => void mcp.handleToggleServerEnabled(server.id)}
                        >
                          <span className={cn("mr-2 size-2 rounded-full", statusColor(server))} />
                          {server.name}
                        </DropdownMenuCheckboxItem>
                      ))}
                    </DropdownMenuContent>
                  </DropdownMenu>
                  <span className="flex-1" />
                  <button type="button" className={pill} aria-pressed={inspecting} onClick={() => setInspecting((value) => !value)}>
                    <Activity className="size-4" />
                    {t("play.inspect")}
                  </button>
                </>
              }
              toolbar={
                <button type="button" className="inline-flex h-8 items-center gap-1 rounded-full px-2 text-xs text-muted-foreground hover:bg-muted hover:text-foreground" title={t("play.mcp")} aria-label={`${t("play.mcp")}: ${toolCount}`} onClick={() => setPanel("mcp")}>
                  <Wrench className="size-4" />
                  {toolCount}
                </button>
              }
            />
          </main>

          {inspecting && (
            <aside className="app-scroll w-96 shrink-0 overflow-y-auto border-l border-border bg-card p-3">
              <PanelHeader title={t("play.inspect")} onClose={() => setInspecting(false)} />
              <Inspector />
            </aside>
          )}
        </div>
      </ToolContext.Provider>
    </AssistantRuntimeProvider>
  );
}

function PanelHeader({ title, onClose }: { title: string; onClose: () => void }) {
  const { t } = useAppPreferences();
  return (
    <div className="mb-3 flex items-center justify-between">
      <h2 className="text-sm font-semibold">{title}</h2>
      <button type="button" aria-label={t("play.close")} onClick={onClose} className="rounded-md p-1 text-muted-foreground hover:bg-muted">
        <X className="size-4" />
      </button>
    </div>
  );
}

function modelName(config: LLMConfig) {
  if (config.provider === "azure") return config.deployment;
  return config.provider === "bedrock" ? config.modelId : config.model;
}

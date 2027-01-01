"use client";

import { AssistantChatTransport, useChatRuntime } from "@assistant-ui/ai-sdk";
import { AssistantRuntimeProvider, useAuiState } from "@assistant-ui/react";
import { lastAssistantMessageIsCompleteWithApprovalResponses } from "ai";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type RefObject } from "react";

import type { SystemPrompt } from "@/components/chat/system-prompt-section";
import { InspectorPage } from "@/components/mcp-inspector/inspector-page";
import { useAppPreferences } from "@/components/providers/app-preferences-provider";
import { ProviderLogo } from "@/components/setup/provider-logo";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuSeparator,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Activity, Brain, ChevronDown, FileText, Plug, Wrench, X } from "@/components/ui/icons";
import { useMcpServers } from "@/hooks/use-mcp-servers";
import { apiFetch, UNAUTHORIZED_EVENT } from "@/lib/api-client";
import { forgetOldSecrets, readSessionJson, writeSessionJson } from "@/lib/client-storage";
import { mcpHealth, serverStatus } from "@/lib/mcp-health";
import { modelName } from "@/lib/model-configs";
import { recordRuns, type Runs } from "@/lib/session-usage";
import { isToolEnabled, policyKey, toolFingerprint, toolFunctionName, type ToolPolicy } from "@/lib/tool-policy";
import { cn } from "@/lib/utils";
import type { McpDiscoveredTool, McpServerConfig } from "@/types/mcp";

import { BackupPanel } from "./backup-panel";
import { AboutPanel } from "./about-panel";
import { AppHeader } from "./app-header";
import { createFileAttachments } from "./attachments";
import { createDictation } from "./dictation";
import { Inspector } from "./inspector";
import { ManagerDialog } from "./manager-dialog";
import { McpManager } from "./mcp-manager";
import { ModelsManager } from "./models-manager";
import { PromptPanel } from "./prompt-panel";
import { STATUS_DOT } from "./server-status";
import { PANEL_TITLES, Sidebar, type Panel, type View } from "./sidebar";
import { Thread } from "./thread";
import { ToolContext } from "./tool-card";
import type { ToolRef } from "./types";
import { UsageDashboard } from "./usage-dashboard";
import { useModels } from "./use-models";
import { CopyConversation, SessionTokens, UsageTracker } from "./usage-panel";

const PROMPT_KEY = "ai-chat-custom-prompt";
const SKIPPED_KEY = "mcp-hub-chat-skipped-servers";

/** What the next request carries: ids and the prompt. The transport is created once and reads it when sending. */
function createRequestStore() {
  let body: Record<string, unknown> = {};
  return {
    setBody: (next: Record<string, unknown>) => void (body = next),
    read: () => body,
  };
}

function readJson<T>(key: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null") as T | null;
  } catch {
    return null;
  }
}

export function PlaygroundShell() {
  const { locale, t } = useAppPreferences();
  const mcp = useMcpServers();
  const [panel, setPanel] = useState<Panel | null>(null);
  const [view, setView] = useState<View>("chat");
  // Mounted on the first visit and then only hidden, so neither screen loses what is on it.
  const [visited, setVisited] = useState(false);
  const showView = useCallback((next: View) => {
    setView(next);
    if (next === "inspector") setVisited(true);
  }, []);
  const [runs, setRuns] = useState<Runs>({});
  const addRuns = useCallback((seen: Runs) => setRuns((current) => recordRuns(current, seen)), []);
  const [inspecting, setInspecting] = useState(false);
  const models = useModels({ failed: t("sidebar.testFailed"), network: t("sidebar.networkError") });
  const { selected } = models;
  // Enabled servers take part in the chat unless unchecked here.
  const [skipped, setSkipped] = useState<string[]>([]);
  const [locked, setLocked] = useState(false);
  const [prompts, setPrompts] = useState<SystemPrompt[]>([]);
  const [activePromptId, setActivePromptId] = useState<string | null>(null);

  // Browser storage is only available after mount, so this state cannot start filled.
  useEffect(() => {
    forgetOldSecrets();
    setSkipped(readSessionJson<string[]>(SKIPPED_KEY) ?? []);
    const stored = readJson<{ prompts?: SystemPrompt[]; activeId?: string | null }>(PROMPT_KEY);
    setPrompts(stored?.prompts ?? []);
    setActivePromptId(stored?.activeId ?? null);
    const lock = () => setLocked(true);
    window.addEventListener(UNAUTHORIZED_EVENT, lock);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, lock);
  }, []);

  const [store] = useState(createRequestStore);
  const { policies, setPolicy } = mcp;

  const savePolicy = useCallback(
    (server: McpServerConfig, tool: McpDiscoveredTool, policy: ToolPolicy) => setPolicy(server.id, tool.name, { policy, fingerprint: toolFingerprint(tool) }),
    [setPolicy],
  );
  const saveGroupPolicy = useCallback(
    (server: McpServerConfig, tools: McpDiscoveredTool[], policy: ToolPolicy) => void setPolicy(server.id, tools.map((tool) => tool.name), { policy }),
    [setPolicy],
  );
  const setToolEnabled = useCallback(
    (server: McpServerConfig, tool: McpDiscoveredTool, enabled: boolean) => void setPolicy(server.id, tool.name, { enabled }),
    [setPolicy],
  );

  const inChat = useMemo(() => mcp.mcpServers.filter((server) => server.enabled && !skipped.includes(server.id)), [mcp.mcpServers, skipped]);
  const chooseServers = (next: string[]) => {
    setSkipped(next);
    writeSessionJson(SKIPPED_KEY, next);
  };

  const serverIds = useMemo(() => inChat.map((server) => server.id), [inChat]);
  useEffect(() => {
    store.setBody({
      modelId: selected?.id ?? "",
      serverIds,
      locale,
      customPrompt: prompts.find((prompt) => prompt.id === activePromptId)?.content || undefined,
    });
  }, [activePromptId, selected, serverIds, prompts, locale, store]);

  const [transport] = useState(
    () =>
      new AssistantChatTransport({
        api: "/api/chat",
        fetch: ((input: RequestInfo | URL, init?: RequestInit) => apiFetch(String(input), init)) as typeof fetch,
        body: store.read,
      }),
  );
  // The adapters are created once, so they read the current language through this.
  const words = useRef({ locale, unsupported: "", tooLarge: "", tooMany: "" });
  useEffect(() => {
    words.current = { locale, unsupported: t("attach.unsupported"), tooLarge: t("attach.tooLarge"), tooMany: t("attach.tooMany") };
  }, [locale, t]);
  const attached = useRef(0);
  const [adapters] = useState(() => {
    const dictation = createDictation(() => words.current.locale);
    return {
      attachments: createFileAttachments(
        {
          get unsupported() { return words.current.unsupported; },
          get tooLarge() { return words.current.tooLarge; },
          get tooMany() { return words.current.tooMany; },
        },
        () => attached.current,
      ),
      dictation,
    };
  });
  // Only the browser knows if it can dictate, so the server render assumes it cannot.
  const dictationSupported = useSyncExternalStore(
    () => () => undefined,
    () => Boolean(adapters.dictation),
    () => false,
  );
  const runtime = useChatRuntime({
    transport,
    adapters,
    sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithApprovalResponses,
    // A reply can save a permission ("always allow"), which the screen then has to show.
    onFinish: () => void mcp.refresh().catch(() => undefined),
  });

  const tools = useMemo(
    () =>
      new Map<string, ToolRef>(
        mcp.mcpServers.flatMap((server) =>
          server.tools.map((tool) => [toolFunctionName(server, tool.name, mcp.mcpServers), { server, tool }] as const),
        ),
      ),
    [mcp.mcpServers],
  );
  const toolContext = useMemo(() => ({ lookup: (name: string) => tools.get(name) }), [tools]);

  // Changed in another tab: this one stops sending what was removed there, and does not write it back.
  useEffect(() => {
    const reload = (event: StorageEvent) => {
      if (event.key !== PROMPT_KEY && event.key !== null) return;
      const stored = readJson<{ prompts?: SystemPrompt[]; activeId?: string | null }>(PROMPT_KEY);
      setPrompts(stored?.prompts ?? []);
      setActivePromptId(stored?.activeId ?? null);
    };
    window.addEventListener("storage", reload);
    return () => window.removeEventListener("storage", reload);
  }, []);

  function savePrompts(next: SystemPrompt[], activeId: string | null) {
    setPrompts(next);
    setActivePromptId(activeId);
    localStorage.setItem(PROMPT_KEY, JSON.stringify({ prompts: next, activeId }));
  }

  const eligible = mcp.mcpServers.filter((server) => server.enabled);
  const toolCount = inChat
    .filter((server) => server.connectionStatus === "connected")
    .reduce((total, server) => total + server.tools.filter((tool) => isToolEnabled(policies[policyKey(server.id, tool.name)])).length, 0);
  const activePrompt = prompts.find((prompt) => prompt.id === activePromptId)?.content;
  const health = mcpHealth(inChat);
  const healthColor = { off: "bg-muted-foreground/40", ok: "bg-[var(--color-success)]", pending: "bg-[var(--color-warning)]", error: "bg-destructive" }[health];
  const close = () => setPanel(null);
  const window_ = panel && {
    models: { description: t("models.description") },
    prompt: { description: t("sidebar.promptDialogDescription") },
    mcp: { description: t("mcp.managerDescription") },
    usage: { description: t("usage.description") },
    backup: { description: t("backup.description") },
    about: { description: t("about.description") },
  }[panel];
  const pill = "inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 text-ui text-muted-foreground transition-colors hover:bg-muted hover:text-foreground aria-pressed:bg-muted aria-pressed:text-foreground";
  const contextButton = "inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-meta tabular-nums text-muted-foreground transition-colors hover:bg-muted hover:text-foreground";

  return (
    <AssistantRuntimeProvider runtime={runtime}>
      <ToolContext.Provider value={toolContext}>
        <UsageTracker onRuns={addRuns} />
        <AttachmentCount countRef={attached} />
        <div className="playground flex h-[100dvh] flex-col overflow-hidden bg-background text-ui text-foreground">
          <AppHeader />
          {locked && (
            <p role="alert" className="border-b border-destructive px-3 py-2 text-center text-ui text-destructive">
              {t("auth.locked")}
            </p>
          )}
          <div className="flex min-h-0 flex-1">
          <Sidebar view={view} onView={showView} panel={panel} onPanel={setPanel} onNewChat={() => void runtime.threads.switchToNewThread()} />

          <div className="relative flex min-w-0 flex-1">
          {panel && window_ && (
            <ManagerDialog key={panel} title={t(PANEL_TITLES[panel])} onClose={close} {...window_}>
              {panel === "prompt" && <PromptPanel prompts={prompts} activePromptId={activePromptId} onSave={savePrompts} />}
              {panel === "models" && <ModelsManager models={models} />}
              {panel === "mcp" && (
                <McpManager
                  mcp={mcp}
                  policies={policies}
                  onPolicy={savePolicy}
                  onGroupPolicy={saveGroupPolicy}
                  onToolEnabled={setToolEnabled}
                  onInsertText={(text) => {
                    runtime.thread.composer.setText(text);
                    showView("chat");
                    close();
                  }}
                />
              )}
              {panel === "usage" && <UsageDashboard runs={runs} />}
              {panel === "backup" && (
                <BackupPanel
                  prompts={prompts}
                  activePromptId={activePromptId}
                  onPrompts={savePrompts}
                  onRestored={() => {
                    void models.refresh();
                    void mcp.refresh();
                  }}
                />
              )}
              {panel === "about" && <AboutPanel />}
            </ManagerDialog>
          )}

          {visited && (
            <div className={cn("flex min-w-0 flex-1", view !== "inspector" && "hidden")}>
              <InspectorPage mcp={mcp} policies={policies} onPolicy={savePolicy} onManage={() => setPanel("mcp")} />
            </div>
          )}

          <div className={cn("flex min-w-0 flex-1", view !== "chat" && "hidden")}>
          <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex h-10 shrink-0 items-center justify-between border-b border-border px-3">
            <button type="button" className={contextButton} onClick={() => setPanel("prompt")}>
              <FileText className="size-4" />
              {t(activePrompt ? "play.promptOn" : "play.promptOff")}
              {activePrompt && <span className="size-1.5 rounded-full bg-[var(--color-success)]" />}
            </button>
            <div className="flex items-center gap-1">
              <SessionTokens runs={runs} className={contextButton} onClick={() => setPanel("usage")} />
              <CopyConversation />
            </div>
          </div>

          <main className="flex min-h-0 min-w-0 flex-1">
            <Thread
              disabled={models.isLoaded && !selected}
              dictationSupported={dictationSupported}
              header={
                <>
                  <DropdownMenu modal={false}>
                    <DropdownMenuTrigger className={pill} aria-label={`${t("models.select")}: ${models.selected?.name ?? t("play.noModel")}`}>
                      {models.selected ? (
                        <ProviderLogo provider={models.selected.config.provider} className="size-4 rounded-none border-0 bg-transparent shadow-none dark:shadow-none" iconClassName="size-4" />
                      ) : (
                        <Brain className="size-4" />
                      )}
                      <span className="max-w-48 truncate">{models.selected ? models.selected.name : t("play.noModel")}</span>
                      <ChevronDown className="size-3" />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent side="top" align="start" sideOffset={6} className="min-w-60">
                      <DropdownMenuRadioGroup value={models.selectedId ?? ""} onValueChange={models.select}>
                        {models.entries.map((entry) => (
                          <DropdownMenuRadioItem key={entry.id} value={entry.id} className="gap-2 text-ui">
                            <ProviderLogo provider={entry.config.provider} className="size-4 rounded-none border-0 bg-transparent shadow-none dark:shadow-none" iconClassName="size-4" />
                            <span className="min-w-0 flex-1 truncate">{entry.name}</span>
                            <span className="ml-3 max-w-32 truncate text-meta text-muted-foreground">
                              {modelName(entry.config)}
                            </span>
                          </DropdownMenuRadioItem>
                        ))}
                      </DropdownMenuRadioGroup>
                      {models.entries.length > 0 && <DropdownMenuSeparator />}
                      <DropdownMenuItem className="text-ui" onSelect={() => setPanel("models")}>
                        {t("models.manage")}
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                  <DropdownMenu modal={false}>
                    <DropdownMenuTrigger className={pill} aria-label={`MCP ${inChat.length}/${eligible.length}, ${t(`play.mcpHealth.${health}`)}`} title={t(`play.mcpHealth.${health}`)}>
                      <Plug className="size-4" />
                      MCP {inChat.length}/{eligible.length}
                      <span data-health={health} className={cn("size-1.5 rounded-full", healthColor)} />
                      <ChevronDown className="size-3" />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent side="top" align="start" sideOffset={6} className="min-w-60">
                      {eligible.length === 0 && <p className="max-w-56 px-2 py-1 text-ui">{t("play.noServers")}</p>}
                      {eligible.map((server) => (
                        <DropdownMenuCheckboxItem
                          key={server.id}
                          className="text-ui"
                          checked={!skipped.includes(server.id)}
                          onSelect={(event) => event.preventDefault()}
                          onCheckedChange={(checked) => chooseServers(checked ? skipped.filter((id) => id !== server.id) : [...skipped, server.id])}
                        >
                          <span className={cn("mr-2 size-2 rounded-full", STATUS_DOT[serverStatus(server, mcp.retestingServerIds.includes(server.id))])} />
                          <span className="min-w-0 flex-1 truncate">{server.name}</span>
                          <span className="ml-3 text-meta text-muted-foreground">
                            {server.tools.filter((tool) => isToolEnabled(policies[policyKey(server.id, tool.name)])).length} {t("play.tools")}
                          </span>
                        </DropdownMenuCheckboxItem>
                      ))}
                      {eligible.length > 1 && (
                        <>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem className="text-ui" onSelect={(event) => { event.preventDefault(); chooseServers([]); }}>
                            {t("play.selectAll")}
                          </DropdownMenuItem>
                          <DropdownMenuItem className="text-ui" onSelect={(event) => { event.preventDefault(); chooseServers(eligible.map((server) => server.id)); }}>
                            {t("play.selectNone")}
                          </DropdownMenuItem>
                        </>
                      )}
                      <DropdownMenuSeparator />
                      <DropdownMenuItem className="text-ui" onSelect={() => setPanel("mcp")}>
                        {t("mcp.manage")}
                      </DropdownMenuItem>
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
                <button type="button" className="inline-flex h-8 items-center gap-1 rounded-full px-2 text-ui text-muted-foreground hover:bg-muted hover:text-foreground" title={t("play.mcp")} aria-label={`${t("play.mcp")}: ${toolCount}`} onClick={() => setPanel("mcp")}>
                  <Wrench className="size-4" />
                  {toolCount}
                </button>
              }
            />
          </main>
          </div>

          {inspecting && (
            <aside className="app-scroll w-96 max-w-full min-w-0 shrink-0 overflow-y-auto border-l border-border bg-card p-3 max-lg:w-72 max-md:absolute max-md:inset-y-0 max-md:right-0 max-md:z-10 max-md:shadow-xl">
              <PanelHeader title={t("play.inspect")} onClose={() => setInspecting(false)} />
              <Inspector servers={mcp.mcpServers} />
            </aside>
          )}
          </div>
          </div>
          </div>
        </div>
      </ToolContext.Provider>
    </AssistantRuntimeProvider>
  );
}

/** Lets the attachment adapter know how many files the message box already holds. */
function AttachmentCount({ countRef }: { countRef: RefObject<number> }) {
  const length = useAuiState((state) => state.composer.attachments.length);
  useEffect(() => {
    countRef.current = length;
  }, [countRef, length]);
  return null;
}

function PanelHeader({ title, onClose }: { title: string; onClose: () => void }) {
  const { t } = useAppPreferences();
  return (
    <div className="mb-3 flex items-center justify-between">
      <h2 className="text-panel font-semibold">{title}</h2>
      <button type="button" aria-label={t("play.close")} onClick={onClose} className="rounded-md p-1 text-muted-foreground hover:bg-muted">
        <X className="size-4" />
      </button>
    </div>
  );
}

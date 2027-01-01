"use client";

import { useCallback, useState } from "react";

import { translateError } from "@/lib/error-messages";
import { useAppPreferences } from "@/components/providers/app-preferences-provider";
import { STATUS_DOT } from "@/components/playground/server-status";
import type { PolicyProps } from "@/components/playground/tool-policy-select";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ChevronDown, LoaderCircle, Plus } from "@/components/ui/icons";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { useMcpServers } from "@/hooks/use-mcp-servers";
import { apiFetch } from "@/lib/api-client";
import type { InspectorSnapshot } from "@/lib/mcp-inspector";
import type { McpLogEntry } from "@/lib/mcp-log";
import { serverStatus } from "@/lib/mcp-health";
import { cn } from "@/lib/utils";

import { PromptsView } from "./prompts-view";
import { ProtocolView } from "./protocol-view";
import { ResourcesView } from "./resources-view";
import { JsonBlock } from "./result-view";
import { ToolsView } from "./tools-view";

/** Runs one Inspector action on the connected server, and reports its failure. */
export type Send = <Data>(body: Record<string, unknown>) => Promise<{ data?: Data; error?: string }>;

type Props = { mcp: ReturnType<typeof useMcpServers>; onManage: () => void } & Pick<PolicyProps, "policies" | "onPolicy">;

export function InspectorPage({ mcp, policies, onPolicy, onManage }: Props) {
  const { t, locale } = useAppPreferences();
  const [chosen, setChosen] = useState<string | null>(null);
  const [session, setSession] = useState<{ id: string; snapshot: InspectorSnapshot } | null>(null);
  const [entries, setEntries] = useState<McpLogEntry[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ message: string; needsAuth?: boolean } | null>(null);
  const [pong, setPong] = useState<number | null>(null);

  const server = mcp.mcpServers.find((item) => item.id === chosen) ?? mcp.mcpServers.find((item) => item.enabled) ?? mcp.mcpServers[0];
  // A session belongs to one server, and the backend drops it when that server is turned off.
  const snapshot = session && session.id === server?.id && server.enabled ? session.snapshot : null;

  const loadLog = useCallback(async (serverId: string, clear = false) => {
    const response = await apiFetch("/api/mcp/log", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ serverId, clear }),
    });
    const data = (await response.json().catch(() => ({}))) as { entries?: McpLogEntry[] };
    setEntries((data.entries ?? []).filter((entry) => entry.source === "inspector"));
  }, []);

  const send = useCallback(
    async <Data,>(body: Record<string, unknown>) => {
      if (!server) return { error: "" };
      setError(null);
      try {
        const response = await apiFetch("/api/mcp/inspector", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: server.id, ...body }),
        });
        const data = (await response.json().catch(() => ({}))) as Data & { error?: string; needsAuth?: boolean };
        if (!response.ok) {
          const message = data.error ?? `HTTP ${response.status}`;
          if (data.needsAuth || /^Not connected/.test(message)) setSession(null);
          setError({ message, needsAuth: data.needsAuth });
          return { error: message };
        }
        return { data: data as Data };
      } catch (cause) {
        const message = cause instanceof Error ? cause.message : String(cause);
        setError({ message });
        return { error: message };
      } finally {
        void loadLog(server.id);
      }
    },
    [server, loadLog],
  );

  async function open(action: "connect" | "refresh") {
    if (!server) return;
    setBusy(true);
    setPong(null);
    const { data } = await send<InspectorSnapshot>({ action });
    if (data) setSession({ id: server.id, snapshot: data });
    setBusy(false);
  }

  async function disconnect() {
    await send({ action: "disconnect" });
    setSession(null);
    setPong(null);
  }

  /** Opens the sign-in window again. It has to start from a click. */
  async function signIn() {
    if (!server) return;
    await mcp.reauthorize(server.id);
    await open("connect");
  }

  if (!server) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="text-ui text-muted-foreground">{t("play.noServers")}</p>
        <Button variant="outline" size="sm" onClick={onManage}>
          <Plus />
          {t("inspector.addServer")}
        </Button>
      </div>
    );
  }

  const needsAuth = server.needsAuth || error?.needsAuth;

  return (
    <div className="app-scroll min-w-0 flex-1 overflow-y-auto">
      <div className="mx-auto max-w-[96rem] space-y-4 p-5">
        <div>
          <h1 className="text-base font-semibold">MCP Inspector</h1>
          <p className="text-ui text-muted-foreground">{t("inspector.description")}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <DropdownMenu modal={false}>
            <DropdownMenuTrigger
              aria-label={`${t("inspector.server")}: ${server.name}`}
              className="inline-flex h-8 items-center gap-2 rounded-lg border border-border bg-card px-2.5 text-ui hover:bg-muted"
            >
              <span className={cn("size-2 rounded-full", STATUS_DOT[snapshot ? "connected" : serverStatus(server, false)])} />
              <span className="max-w-56 truncate">{server.name}</span>
              <ChevronDown className="size-3" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="min-w-56">
              <DropdownMenuRadioGroup
                value={server.id}
                onValueChange={(id) => {
                  setChosen(id);
                  setError(null);
                  setPong(null);
                  void loadLog(id);
                }}
              >
                {mcp.mcpServers.map((item) => (
                  <DropdownMenuRadioItem key={item.id} value={item.id} className="gap-2 text-ui">
                    <span className={cn("size-2 rounded-full", STATUS_DOT[serverStatus(item, false)])} />
                    {item.name}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
          <Button variant="outline" size="sm" onClick={onManage}>
            <Plus />
            {t("inspector.addServer")}
          </Button>

          {snapshot ? (
            <>
              <Button variant="outline" size="sm" onClick={() => void disconnect()}>
                {t("inspector.disconnect")}
              </Button>
              <Button variant="outline" size="sm" disabled={busy} onClick={() => void open("refresh")}>
                {t("log.refresh")}
              </Button>
              <Button variant="outline" size="sm" onClick={async () => setPong((await send<{ durationMs: number }>({ action: "ping" })).data?.durationMs ?? null)}>
                Ping
              </Button>
              {pong !== null && <span role="status" className="text-meta tabular-nums text-muted-foreground">pong · {pong} ms</span>}
            </>
          ) : (
            <Button size="sm" disabled={busy || !server.enabled} onClick={() => void open("connect")}>
              {t("inspector.connect")}
            </Button>
          )}
          {needsAuth && server.enabled && (
            <Button variant="outline" size="sm" onClick={() => void signIn()}>
              {t("mcp.signInAgain")}
            </Button>
          )}
          {busy && <LoaderCircle className="size-4 animate-spin text-muted-foreground" />}
          <span className="flex-1" />
          <span data-connection className="text-meta text-muted-foreground">
            {snapshot ? `${t("inspector.connected")} · ${snapshot.transport} · MCP ${snapshot.protocolVersion ?? "?"}` : t("inspector.disconnected")}
          </span>
        </div>

        {!server.enabled && (
          <p className="text-ui text-muted-foreground">
            {t("inspector.enableFirst")}{" "}
            <button type="button" className="underline" onClick={onManage}>
              {t("mcp.manage")}
            </button>
          </p>
        )}
        {needsAuth && <p role="status" className="text-ui text-muted-foreground">{t("mcp.needsAuth")}</p>}
        {error && (
          <p role="alert" className="break-words rounded-lg border border-destructive px-3 py-2 text-ui text-destructive">
            {translateError(error.message, locale)}
          </p>
        )}

        <Tabs key={server.id} defaultValue="tools">
          <TabsList>
            <TabsTrigger value="tools">{t("inspector.tools")}{snapshot && ` (${snapshot.tools.length})`}</TabsTrigger>
            <TabsTrigger value="resources">{t("inspector.resources")}{snapshot && ` (${snapshot.resources.length + snapshot.templates.length})`}</TabsTrigger>
            <TabsTrigger value="prompts">{t("inspector.prompts")}{snapshot && ` (${snapshot.prompts.length})`}</TabsTrigger>
            <TabsTrigger value="server">{t("inspector.info")}</TabsTrigger>
            <TabsTrigger value="protocol">{t("inspector.protocol")}</TabsTrigger>
          </TabsList>

          {/* Kept mounted so that a form and its result survive a look at another tab. */}
          <TabsContent value="tools" forceMount className="pt-3 data-[state=inactive]:hidden">
            {snapshot ? <ToolsView server={server} tools={snapshot.tools} send={send} onSaved={() => void mcp.refresh().catch(() => undefined)} policies={policies} onPolicy={onPolicy} /> : <NotConnected />}
          </TabsContent>
          <TabsContent value="resources" forceMount className="pt-3 data-[state=inactive]:hidden">
            {snapshot ? <ResourcesView snapshot={snapshot} send={send} /> : <NotConnected />}
          </TabsContent>
          <TabsContent value="prompts" forceMount className="pt-3 data-[state=inactive]:hidden">
            {snapshot ? <PromptsView prompts={snapshot.prompts} send={send} /> : <NotConnected />}
          </TabsContent>
          <TabsContent value="server" className="space-y-3 pt-3">
            {snapshot ? (
              <>
                <JsonBlock title={t("inspector.serverInfo")} value={{ ...snapshot.info, protocolVersion: snapshot.protocolVersion, transport: snapshot.transport, connectedAt: new Date(snapshot.connectedAt).toISOString() }} />
                <JsonBlock title="Capabilities" value={snapshot.capabilities} />
                {snapshot.instructions && <JsonBlock title={t("inspector.instructions")} value={snapshot.instructions} />}
                {snapshot.errors.length > 0 && <JsonBlock title={t("inspector.listErrors")} value={snapshot.errors} />}
              </>
            ) : (
              <NotConnected />
            )}
          </TabsContent>
          <TabsContent value="protocol" className="pt-3">
            <ProtocolView entries={entries} transport={server.transport} onRefresh={() => void loadLog(server.id)} onClear={() => void loadLog(server.id, true)} />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}

function NotConnected() {
  const { t } = useAppPreferences();
  return <p className="text-ui text-muted-foreground">{t("inspector.notConnected")}</p>;
}

"use client";

import { useState } from "react";

import { McpExtras } from "@/components/chat/mcp-extras";
import { McpImportDialog } from "@/components/chat/mcp-import-dialog";
import { McpLogDialog } from "@/components/chat/mcp-log-dialog";
import { McpServerDialog } from "@/components/chat/mcp-server-dialog";
import { useAppPreferences } from "@/components/providers/app-preferences-provider";
import { Button } from "@/components/ui/button";
import { ChevronRight, PencilLine, Plus, RefreshCw, Trash2 } from "@/components/ui/icons";
import type { useMcpServers } from "@/hooks/use-mcp-servers";
import { policyKey, resolvePolicy, type ToolPolicies, type ToolPolicy } from "@/lib/tool-policy";
import { cn } from "@/lib/utils";
import type { McpDiscoveredTool, McpServerConfig } from "@/types/mcp";

type Props = {
  mcp: ReturnType<typeof useMcpServers>;
  policies: ToolPolicies;
  onPolicy: (server: McpServerConfig, tool: McpDiscoveredTool, policy: ToolPolicy) => void;
  onInsertText: (text: string) => void;
};

export function statusColor(server: McpServerConfig) {
  if (!server.enabled) return "bg-muted-foreground/40";
  if (server.connectionStatus === "connected") return "bg-[var(--color-success)]";
  return server.connectionStatus === "error" ? "bg-destructive" : "bg-[var(--color-warning)]";
}

export function McpPanel({ mcp, policies, onPolicy, onInsertText }: Props) {
  const { t } = useAppPreferences();
  const [dialog, setDialog] = useState<{ open: boolean; server: McpServerConfig | null }>({ open: false, server: null });
  const [expanded, setExpanded] = useState<string | null>(null);
  const action = "inline-flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground";

  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <Button size="sm" onClick={() => setDialog({ open: true, server: null })}>
          <Plus className="size-4" />
          {t("play.addServer")}
        </Button>
        <McpImportDialog existingNames={mcp.mcpServers.map((server) => server.name)} onImport={mcp.handleImportServers} />
      </div>
      {mcp.mcpServers.length === 0 && <p className="text-xs text-muted-foreground">{t("play.noServers")}</p>}
      {mcp.mcpServers.map((server) => (
        <div key={server.id} className="rounded-lg border border-border">
          <div className="flex items-center gap-2 px-2 py-2">
            <button
              type="button"
              aria-expanded={expanded === server.id}
              onClick={() => setExpanded((current) => (current === server.id ? null : server.id))}
              className="flex min-w-0 flex-1 items-center gap-2 text-left text-sm"
            >
              <ChevronRight className={cn("size-4 shrink-0 text-muted-foreground", expanded === server.id && "rotate-90")} />
              <span className={cn("size-2 shrink-0 rounded-full", statusColor(server))} />
              <span className="truncate">{server.name}</span>
              <span className="ml-auto text-xs text-muted-foreground">{server.tools.length}</span>
            </button>
            <input
              type="checkbox"
              role="switch"
              aria-label={`${t("play.enabled")}: ${server.name}`}
              checked={server.enabled}
              disabled={mcp.togglingServerIds.includes(server.id)}
              onChange={() => void mcp.handleToggleServerEnabled(server.id)}
            />
          </div>
          {server.enabled && server.errorMessage && server.connectionStatus === "error" && (
            <p className="break-words px-3 pb-2 text-xs text-destructive">{server.errorMessage}</p>
          )}
          {expanded === server.id && (
            <div className="space-y-2 border-t border-border p-2">
              <div className="flex items-center gap-1">
                <button type="button" className={action} title={t("play.retest")} aria-label={t("play.retest")} onClick={() => void mcp.handleRetestServer(server.id)}>
                  <RefreshCw className={cn("size-4", mcp.retestingServerIds.includes(server.id) && "animate-spin")} />
                </button>
                <button type="button" className={action} title={t("play.edit")} aria-label={t("play.edit")} onClick={() => setDialog({ open: true, server })}>
                  <PencilLine className="size-4" />
                </button>
                <button type="button" className={action} title={t("play.remove")} aria-label={t("play.remove")} onClick={() => mcp.handleRemoveServer(server.id)}>
                  <Trash2 className="size-4" />
                </button>
                <McpLogDialog serverId={server.id} serverName={server.name} />
              </div>
              {server.tools.map((tool) => (
                <div key={tool.name} className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate font-mono text-xs" title={tool.description}>
                    {tool.name}
                  </span>
                  <select
                    aria-label={tool.name}
                    value={resolvePolicy(policies[policyKey(server.id, tool.name)], tool)}
                    onChange={(event) => onPolicy(server, tool, event.target.value as ToolPolicy)}
                    className="rounded-md border border-border bg-card px-1 py-0.5 text-xs"
                  >
                    <option value="ask">{t("play.ask")}</option>
                    <option value="allow">{t("play.allow")}</option>
                    <option value="block">{t("play.block")}</option>
                  </select>
                </div>
              ))}
              <McpExtras server={server} onInsertText={onInsertText} />
            </div>
          )}
        </div>
      ))}
      <McpServerDialog
        initialServer={dialog.server}
        isOpen={dialog.open}
        onClose={() => setDialog({ open: false, server: null })}
        onSave={async (server) => {
          await mcp.handleSaveServer(server);
          setDialog({ open: false, server: null });
        }}
      />
    </div>
  );
}

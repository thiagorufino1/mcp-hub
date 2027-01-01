"use client";

import { useAuiState } from "@assistant-ui/react";
import { useContext, useState } from "react";

import { McpLogDialog } from "@/components/chat/mcp-log-dialog";
import { useAppPreferences } from "@/components/providers/app-preferences-provider";
import { ChevronRight } from "@/components/ui/icons";
import { Switch } from "@/components/ui/switch";
import { toolState } from "@/lib/tool-state";
import type { McpServerConfig } from "@/types/mcp";

import { Block, ToolContext } from "./tool-card";
import { ToolStatus } from "./tool-status";
import { formatJson, type ToolOutput } from "./types";

type Call = {
  type: string;
  toolCallId: string;
  toolName: string;
  args: unknown;
  result?: unknown;
  isError?: boolean;
  approval?: { approved?: boolean };
};

/** Every tool call of the conversation, in order, with its raw data, and the log of each server. */
export function Inspector({ servers }: { servers: McpServerConfig[] }) {
  const { t } = useAppPreferences();
  const { lookup } = useContext(ToolContext);
  const messages = useAuiState((state) => state.thread.messages);
  const isRunning = useAuiState((state) => state.thread.isRunning);
  const [raw, setRaw] = useState(false);
  const calls = messages.flatMap((message, index) => {
    const active = index === messages.length - 1 && (isRunning || message.status?.type === "requires-action");
    return (message.content as readonly unknown[])
      .filter((part): part is Call => (part as Call).type === "tool-call")
      .map((call) => ({ call, state: toolState(call, active) }));
  });
  const enabled = servers.filter((server) => server.enabled);
  const heading = "text-meta font-semibold uppercase tracking-wide text-muted-foreground";

  return (
    <div className="space-y-5">
      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <h3 className={heading}>{t("play.calls")}</h3>
          <label className="flex items-center gap-1.5 text-meta text-muted-foreground">
            {t("play.raw")}
            <Switch checked={raw} onCheckedChange={setRaw} aria-label={t("play.raw")} />
          </label>
        </div>
        {calls.length === 0 && <p className="text-ui text-muted-foreground">{t("play.noCalls")}</p>}
        {calls.map(({ call, state }) => {
          const output = call.result as ToolOutput | undefined;
          const ref = lookup(call.toolName);
          return (
            <details key={call.toolCallId} className="group rounded-xl border border-border" open={calls.length === 1}>
              <summary className="flex cursor-pointer list-none items-center gap-2 rounded-xl px-2.5 py-2 text-ui">
                <ToolStatus state={state} iconOnly />
                <span className="min-w-0 flex-1 truncate">
                  <span className="text-muted-foreground">{ref?.server.name ?? "MCP"} · </span>
                  <span className="font-mono text-code font-medium">{ref?.tool.name ?? call.toolName}</span>
                </span>
                {output?.durationMs !== undefined && <span className="text-meta text-muted-foreground">{output.durationMs} ms</span>}
                <ChevronRight className="size-4 shrink-0 text-muted-foreground transition group-open:rotate-90" />
              </summary>
              <div className="space-y-2 border-t border-border p-2.5">
                <ToolStatus state={state} />
                <Block title={t("play.args")} value={formatJson(call.args)} />
                {call.result !== undefined && (
                  <Block title={t("play.result")} value={formatJson(raw ? (output?.raw ?? call.result) : (output?.text ?? call.result))} />
                )}
              </div>
            </details>
          );
        })}
      </section>
      <section className="space-y-2">
        <h3 className={heading}>{t("play.logs")}</h3>
        {enabled.length === 0 && <p className="text-ui text-muted-foreground">{t("play.noServers")}</p>}
        {enabled.map((server) => (
          <div key={server.id} className="flex items-center justify-between gap-2 rounded-xl border border-border px-2.5 py-1.5 text-ui">
            <span className="truncate">{server.name}</span>
            <McpLogDialog serverId={server.id} serverName={server.name} triggerClassName="rounded-md px-2 py-1 text-ui text-muted-foreground hover:bg-muted hover:text-foreground" />
          </div>
        ))}
      </section>
    </div>
  );
}

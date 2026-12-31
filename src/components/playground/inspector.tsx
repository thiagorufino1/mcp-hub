"use client";

import { useAuiState } from "@assistant-ui/react";
import { useContext, useState } from "react";

import { McpLogDialog } from "@/components/chat/mcp-log-dialog";
import { useAppPreferences } from "@/components/providers/app-preferences-provider";
import { Block, ToolContext } from "./tool-card";
import { formatJson, type ToolOutput } from "./types";

type Call = { type: string; toolCallId: string; toolName: string; args: unknown; result?: unknown; isError?: boolean };

/** Every tool call of the conversation, in order, with its raw data. */
export function Inspector() {
  const { t } = useAppPreferences();
  const { lookup } = useContext(ToolContext);
  const messages = useAuiState((state) => state.thread.messages);
  const [raw, setRaw] = useState(false);
  const calls = messages.flatMap((message) =>
    (message.content as readonly unknown[]).filter((part): part is Call => (part as Call).type === "tool-call"),
  );
  const servers = new Map(
    calls.flatMap((call) => {
      const ref = lookup(call.toolName);
      return ref ? [[ref.server.id, ref.server.name] as const] : [];
    }),
  );

  return (
    <div className="space-y-3">
      <label className="flex items-center gap-2 text-xs text-muted-foreground">
        <input type="checkbox" checked={raw} onChange={(event) => setRaw(event.target.checked)} />
        {t("play.raw")}
      </label>
      {calls.length === 0 && <p className="text-xs text-muted-foreground">{t("play.noCalls")}</p>}
      {calls.map((call) => {
        const output = call.result as ToolOutput | undefined;
        const ref = lookup(call.toolName);
        return (
          <details key={call.toolCallId} className="rounded-lg border border-border p-2" open={calls.length === 1}>
            <summary className="cursor-pointer truncate text-xs">
              <span className={call.isError || output?.isError ? "text-destructive" : ""}>
                {ref?.server.name ?? "MCP"} · <span className="font-mono">{ref?.tool.name ?? call.toolName}</span>
              </span>
              {output?.durationMs !== undefined && <span className="text-muted-foreground"> · {output.durationMs} ms</span>}
            </summary>
            <div className="mt-2 space-y-2">
              <Block title={t("play.args")} value={formatJson(call.args)} />
              {call.result !== undefined && (
                <Block title={t("play.result")} value={formatJson(raw ? (output?.raw ?? call.result) : (output?.text ?? call.result))} />
              )}
            </div>
          </details>
        );
      })}
      {[...servers].map(([id, name]) => (
        <div key={id} className="flex items-center gap-2 text-xs">
          <span className="truncate">{name}</span>
          <McpLogDialog serverId={id} serverName={name} />
        </div>
      ))}
    </div>
  );
}

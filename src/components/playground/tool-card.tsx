"use client";

import type { ToolCallMessagePartProps } from "@assistant-ui/react";
import { createContext, useContext, useState } from "react";

import { splitToolName } from "@/lib/tool-policy";
import { useAppPreferences } from "@/components/providers/app-preferences-provider";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { ChevronRight, Wrench } from "@/components/ui/icons";
import { cn } from "@/lib/utils";
import { toolState } from "@/lib/tool-state";
import { useAuiState } from "@assistant-ui/react";
import { ToolStatus } from "./tool-status";
import { formatJson, type ToolOutput, type ToolRef } from "./types";

export const ToolContext = createContext<{
  lookup: (functionName: string) => ToolRef | undefined;
}>({ lookup: () => undefined });

export function ToolCard({ toolName, args, result, isError, status, approval, respondToApproval }: ToolCallMessagePartProps) {
  const { t } = useAppPreferences();
  const { lookup } = useContext(ToolContext);
  const ref = lookup(toolName);
  const named = splitToolName(toolName);
  const output = result as ToolOutput | string | undefined;
  const details = typeof output === "object" ? output : undefined;

  const active = useAuiState(
    (state) => state.message.isLast && (state.thread.isRunning || state.message.status?.type === "requires-action"),
  );
  const state = toolState({ result, isError, approval }, active || status.type === "running");
  const waiting = state === "waiting";
  const [open, setOpen] = useState(false);
  const expanded = waiting || open;

  return (
    <div data-tool-card={state} className={cn("my-2 rounded-xl border bg-card text-card-foreground", waiting ? "border-primary" : "border-border")}>
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setOpen((value) => !value)}
        className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-ui"
      >
        <Wrench className="size-4 shrink-0 text-muted-foreground" />
        <span className="min-w-0 flex-1 truncate">
          <span className="text-muted-foreground">{ref?.server.name ?? named.server} · </span>
          <span className="font-mono font-medium">{ref?.tool.name ?? named.tool}</span>
        </span>
        {details?.durationMs !== undefined && <span className="text-meta tabular-nums text-muted-foreground">{details.durationMs} ms</span>}
        <ToolStatus state={state} />
        <ChevronRight className={cn("size-4 shrink-0 text-muted-foreground transition", expanded && "rotate-90")} />
      </button>

      {expanded && (
        <div className="space-y-2 border-t border-border px-3 py-2">
          <Block title={t("play.args")} value={formatJson(args)} />
          {result !== undefined && <Block title={t("play.result")} value={formatJson(details?.text ?? output)} />}
        </div>
      )}

      {waiting && (
        <div className="flex flex-wrap gap-2 border-t border-border px-3 py-2">
          <Button size="sm" onClick={() => void respondToApproval({ approved: true })}>
            {t("play.allowOnce")}
          </Button>
          {ref && (
            <Button
              size="sm"
              variant="outline"
              // The server saves the permission itself, once it has accepted the approval and runs the call.
              onClick={() => void respondToApproval({ approved: true, reason: "always" })}
            >
              {t("play.allow")}
            </Button>
          )}
          <Button size="sm" variant="outline" onClick={() => void respondToApproval({ approved: false })}>
            {t("play.deny")}
          </Button>
        </div>
      )}
    </div>
  );
}

export function Block({ title, value }: { title: string; value: string }) {
  const { t } = useAppPreferences();
  return (
    <div>
      <div className="flex items-center justify-between text-meta text-muted-foreground">
        <span>{title}</span>
        <CopyButton value={() => value} label={`${t("play.copy")}: ${title}`} className="-my-1.5" />
      </div>
      <pre className="app-scroll max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-muted p-2 font-mono text-code">{value}</pre>
    </div>
  );
}

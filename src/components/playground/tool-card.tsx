"use client";

import type { ToolCallMessagePartProps } from "@assistant-ui/react";
import { createContext, useContext, useState } from "react";

import { useAppPreferences } from "@/components/providers/app-preferences-provider";
import { Button } from "@/components/ui/button";
import { AlertCircle, CheckCircle2, ChevronRight, LoaderCircle, Wrench, XCircle } from "@/components/ui/icons";
import { cn } from "@/lib/utils";
import { formatJson, type ToolOutput, type ToolRef } from "./types";

export const ToolContext = createContext<{
  lookup: (functionName: string) => ToolRef | undefined;
  alwaysAllow: (ref: ToolRef) => void;
}>({ lookup: () => undefined, alwaysAllow: () => {} });

export function ToolCard({ toolName, args, result, isError, status, approval, respondToApproval }: ToolCallMessagePartProps) {
  const { t } = useAppPreferences();
  const { lookup, alwaysAllow } = useContext(ToolContext);
  const ref = lookup(toolName);
  const output = result as ToolOutput | string | undefined;
  const details = typeof output === "object" ? output : undefined;

  const waiting = Boolean(approval) && approval?.approved === undefined && result === undefined;
  const denied = approval?.approved === false;
  const failed = isError || details?.isError;
  const running = !waiting && !denied && result === undefined && status.type === "running";
  const [open, setOpen] = useState(false);
  const expanded = waiting || open;

  const label = waiting ? t("play.waiting") : denied ? t("play.denied") : failed ? t("play.failed") : running ? t("play.running") : t("play.done");
  const Icon = waiting ? AlertCircle : denied || failed ? XCircle : running ? LoaderCircle : CheckCircle2;

  return (
    <div className={cn("my-2 rounded-xl border bg-card text-card-foreground", waiting ? "border-primary" : "border-border")}>
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setOpen((value) => !value)}
        className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-[13px]"
      >
        <Wrench className="size-4 shrink-0 text-muted-foreground" />
        <span className="min-w-0 flex-1 truncate">
          <span className="text-muted-foreground">{ref?.server.name ?? "MCP"} · </span>
          <span className="font-mono font-medium">{ref?.tool.name ?? toolName}</span>
          {waiting && <span> {t("play.wantsToRun")}</span>}
        </span>
        {details?.durationMs !== undefined && <span className="text-xs text-muted-foreground">{details.durationMs} ms</span>}
        <span className={cn("flex items-center gap-1 text-xs", failed || denied ? "text-destructive" : "text-muted-foreground")}>
          <Icon className={cn("size-4", running && "animate-spin")} />
          {label}
        </span>
        <ChevronRight className={cn("size-4 text-muted-foreground transition", expanded && "rotate-90")} />
      </button>

      {expanded && (
        <div className="space-y-2 border-t border-border px-3 py-2">
          <Block title={t("play.args")} value={formatJson(args)} />
          {result !== undefined && (
            <Block title={t("play.result")} value={formatJson(details?.text ?? output)} />
          )}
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
              onClick={() => {
                alwaysAllow(ref);
                void respondToApproval({ approved: true });
              }}
            >
              {t("play.allow")}
            </Button>
          )}
          <Button size="sm" variant="ghost" onClick={() => void respondToApproval({ approved: false })}>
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
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>{title}</span>
        <button type="button" className="rounded px-1 hover:text-foreground" onClick={() => void navigator.clipboard.writeText(value)}>
          {t("play.copy")}
        </button>
      </div>
      <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-muted p-2 font-mono text-xs">{value}</pre>
    </div>
  );
}

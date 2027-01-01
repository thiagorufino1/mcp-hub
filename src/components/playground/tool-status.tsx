"use client";

import { useAppPreferences } from "@/components/providers/app-preferences-provider";
import { AlertCircle, CheckCircle2, LoaderCircle, Square, XCircle } from "@/components/ui/icons";
import type { ToolState } from "@/lib/tool-state";
import { cn } from "@/lib/utils";

const STATES = {
  waiting: { label: "play.waiting", Icon: AlertCircle, color: "text-[var(--color-warning)]" },
  running: { label: "play.running", Icon: LoaderCircle, color: "text-muted-foreground" },
  done: { label: "play.done", Icon: CheckCircle2, color: "text-[var(--color-success)]" },
  failed: { label: "play.failed", Icon: XCircle, color: "text-destructive" },
  denied: { label: "play.denied", Icon: XCircle, color: "text-destructive" },
  cancelled: { label: "play.cancelled", Icon: Square, color: "text-muted-foreground" },
} as const;

/** How a tool call stands, in the chat and in the inspector alike. */
export function ToolStatus({ state, iconOnly }: { state: ToolState; iconOnly?: boolean }) {
  const { t } = useAppPreferences();
  const { label, Icon, color } = STATES[state];
  return (
    <span className={cn("flex shrink-0 items-center gap-1 text-meta", color)} title={iconOnly ? t(label) : undefined}>
      <Icon className={cn("size-4", state === "running" && "animate-spin")} aria-label={iconOnly ? t(label) : undefined} />
      {!iconOnly && t(label)}
    </span>
  );
}

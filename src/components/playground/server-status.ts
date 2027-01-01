import type { ServerStatus } from "@/lib/mcp-health";

export const STATUS_DOT: Record<ServerStatus, string> = {
  disabled: "bg-muted-foreground/40",
  testing: "animate-pulse bg-[var(--color-warning)]",
  connected: "bg-[var(--color-success)]",
  error: "bg-destructive",
  untested: "bg-muted-foreground/60",
};

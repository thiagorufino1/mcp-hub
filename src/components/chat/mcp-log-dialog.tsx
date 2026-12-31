import { useState } from "react";

import {
  dialogBody,
  dialogContent,
  dialogDescription,
  dialogHeader,
  dialogTitle,
  secondaryButton,
} from "@/components/chat/mcp-dialog-styles";
import { useAppPreferences } from "@/components/providers/app-preferences-provider";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { apiFetch } from "@/lib/api-client";
import { ROUTINE_METHODS, type McpLogEntry } from "@/lib/mcp-log";

export function McpLogDialog({ serverId, serverName }: { serverId: string; serverName: string }) {
  const { t } = useAppPreferences();
  const [entries, setEntries] = useState<McpLogEntry[]>([]);
  const [showRoutine, setShowRoutine] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function load(clear = false) {
    try {
      const response = await apiFetch("/api/mcp/log", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ serverId, clear }),
      });
      const data = (await response.json()) as { entries?: McpLogEntry[]; error?: string };
      if (!response.ok) throw new Error(data.error ?? `HTTP ${response.status}`);
      setEntries(data.entries ?? []);
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  }

  const visible = entries
    .filter((entry) => showRoutine || entry.error || !ROUTINE_METHODS.has(entry.method))
    .reverse();

  return (
    <Dialog onOpenChange={(open) => void (open && load())}>
      <DialogTrigger asChild>
        <button
          type="button"
          className="mr-3 mt-2.5 inline-flex items-center text-muted-foreground/60 transition hover:text-muted-foreground"
        >
          <span className="text-[11px] leading-4">{t("log.button")}</span>
        </button>
      </DialogTrigger>
      <DialogContent className={`max-w-3xl ${dialogContent}`}>
        <DialogHeader className={dialogHeader}>
          <DialogTitle className={dialogTitle}>
            {t("log.button")}: {serverName}
          </DialogTitle>
          <DialogDescription className={dialogDescription}>{t("log.description")}</DialogDescription>
        </DialogHeader>

        <div className={`space-y-3 ${dialogBody}`}>
        <div className="flex flex-wrap items-center gap-3 text-[12px]">
          <Button variant="ghost" size="sm" className={secondaryButton} onClick={() => void load()}>
            {t("log.refresh")}
          </Button>
          <Button variant="ghost" size="sm" className={secondaryButton} onClick={() => void load(true)}>
            {t("log.clear")}
          </Button>
          <label className="flex items-center gap-1.5">
            <input
              type="checkbox"
              checked={showRoutine}
              onChange={(event) => setShowRoutine(event.target.checked)}
            />
            {t("log.routine")}
          </label>
        </div>

        {error ? (
          <p role="alert" className="text-[12px] text-[var(--color-error)]">
            {error}
          </p>
        ) : null}

        <div className="app-scroll max-h-[55vh] min-w-0 space-y-1.5 overflow-y-auto">
          {visible.length === 0 ? (
            <p className="text-[12px] text-muted-foreground">{t("log.empty")}</p>
          ) : null}
          {visible.map((entry) => (
            <details key={entry.id} className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2">
              <summary className="cursor-pointer font-mono text-[12px]">
                {new Date(entry.time).toLocaleTimeString()} {entry.method}
                {entry.durationMs === undefined ? "" : ` · ${entry.durationMs} ms`}
                {entry.error ? <span className="text-[var(--color-error)]"> · {entry.error}</span> : null}
              </summary>
              <pre className="mt-2 whitespace-pre-wrap break-all font-mono text-[11px] text-muted-foreground">
                {JSON.stringify({ request: entry.request, response: entry.response }, null, 2)}
              </pre>
            </details>
          ))}
        </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

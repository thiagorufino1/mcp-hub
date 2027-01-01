import { useState } from "react";

import { translateError } from "@/lib/error-messages";
import {
  dialogBody,
  dialogContent,
  dialogDescription,
  dialogHeader,
  dialogTitle,
} from "@/components/chat/mcp-dialog-styles";
import { useAppPreferences } from "@/components/providers/app-preferences-provider";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { apiFetch } from "@/lib/api-client";
import type { McpLogEntry } from "@/lib/mcp-log";

export function McpLogDialog({ serverId, serverName, triggerClassName }: { serverId: string; serverName: string; triggerClassName?: string }) {
  const { t, locale } = useAppPreferences();
  const [entries, setEntries] = useState<McpLogEntry[]>([]);
  const [showRoutine, setShowRoutine] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function load(clear = false) {
    setLoading(true);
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
    } finally {
      setLoading(false);
    }
  }

  const visible = entries
    .filter((entry) => showRoutine || entry.error || entry.source !== "check")
    .reverse();

  return (
    <Dialog onOpenChange={(open) => void (open && load())}>
      <DialogTrigger asChild>
        <button
          type="button"
          className={triggerClassName ?? "mr-3 mt-2.5 inline-flex items-center text-muted-foreground/60 transition hover:text-muted-foreground"}
        >
          <span className={triggerClassName ? undefined : "text-[11px] leading-4"}>{t("log.button")}</span>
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
          <Button variant="outline" size="sm" onClick={() => void load()}>
            {t("log.refresh")}
          </Button>
          <Button variant="outline" size="sm" onClick={() => void load(true)}>
            {t("log.clear")}
          </Button>
          <label className="flex items-center gap-1.5">
            <Switch checked={showRoutine} onCheckedChange={setShowRoutine} aria-label={t("log.routine")} />
            {t("log.routine")}
          </label>
          <span className="flex-1" />
          {/* The entries arrive already masked by the server. */}
          <CopyButton label={t("log.copyAll")} disabled={entries.length === 0} value={() => JSON.stringify(entries, null, 2)} />
        </div>

        {error ? (
          <p role="alert" className="text-[13px] text-destructive">
            {translateError(error, locale)}
          </p>
        ) : null}

        <div className="app-scroll max-h-[55vh] min-w-0 space-y-1.5 overflow-y-auto">
          {visible.length === 0 ? (
            <p className="text-[13px] text-muted-foreground">{loading ? t("play.loading") : t("log.empty")}</p>
          ) : null}
          {visible.map((entry) => (
            <div key={entry.id} className="flex items-start gap-1" data-log-entry>
            <details className="min-w-0 flex-1 rounded-lg border border-border px-3 py-2">
              <summary className="cursor-pointer font-mono text-[13px]">
                {new Date(entry.time).toLocaleTimeString()}{" "}
                <span className="rounded bg-muted px-1 text-meta text-muted-foreground">{t(`log.source.${entry.source}`)}</span> {entry.method}
                {entry.durationMs === undefined ? "" : ` · ${entry.durationMs} ms`}
                {entry.error ? <span className="text-destructive"> · {translateError(entry.error, locale)}</span> : null}
              </summary>
              <pre className="mt-2 whitespace-pre-wrap break-all rounded-lg bg-muted p-2 font-mono text-[13px]">
                {JSON.stringify({ request: entry.request, response: entry.response }, null, 2)}
              </pre>
            </details>
            <CopyButton label={`${t("log.copy")}: ${entry.method}`} value={() => JSON.stringify(entry, null, 2)} />
            </div>
          ))}
        </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

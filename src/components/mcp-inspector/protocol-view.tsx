"use client";

import { translateError } from "@/lib/error-messages";
import { useAppPreferences } from "@/components/providers/app-preferences-provider";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import type { McpLogEntry } from "@/lib/mcp-log";
import { cn } from "@/lib/utils";

import { JsonBlock, pretty } from "./result-view";

const correlation = (entry: McpLogEntry) => ((entry.request ?? entry.response) as { id?: string | number } | undefined)?.id;

/** The messages of the MCP log that this screen caused, newest first. */
export function ProtocolView({ entries, transport, onRefresh, onClear }: { entries: McpLogEntry[]; transport: string; onRefresh: () => void; onClear: () => void }) {
  const { t, locale } = useAppPreferences();

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="sm" onClick={onRefresh}>
          {t("log.refresh")}
        </Button>
        <Button variant="outline" size="sm" onClick={onClear}>
          {t("log.clear")}
        </Button>
        <span className="text-meta text-muted-foreground">{t("inspector.protocolNote")}</span>
        <span className="flex-1" />
        <CopyButton label={t("log.copyAll")} disabled={entries.length === 0} value={() => pretty(entries)} />
      </div>
      {entries.length === 0 && <p className="text-ui text-muted-foreground">{t("log.empty")}</p>}
      {[...entries].reverse().map((entry) => (
        <details key={entry.id} className="rounded-lg border border-border px-3 py-1.5">
          <summary className="flex cursor-pointer flex-wrap items-center gap-2 text-ui">
            <span className={cn("size-2 rounded-full", entry.error ? "bg-destructive" : "bg-[var(--color-success)]")} />
            <span className="font-mono text-code">{entry.method}</span>
            {correlation(entry) !== undefined && <span className="text-meta text-muted-foreground">id {correlation(entry)}</span>}
            <span className="flex-1" />
            <span className="text-meta tabular-nums text-muted-foreground">
              {new Date(entry.time).toLocaleTimeString(locale)} · {transport}
              {entry.durationMs !== undefined && ` · ${entry.durationMs} ms`}
            </span>
          </summary>
          <div className="space-y-2 py-2">
            {entry.error && <p className="break-words text-ui text-destructive">{translateError(entry.error, locale)}</p>}
            {entry.request !== undefined && <JsonBlock title="Request" value={entry.request} />}
            {entry.response !== undefined && <JsonBlock title={entry.request === undefined ? t("inspector.notification") : "Response"} value={entry.response} />}
          </div>
        </details>
      ))}
    </div>
  );
}

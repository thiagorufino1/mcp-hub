import { useState } from "react";

import {
  dialogBody,
  dialogContent,
  dialogDescription,
  dialogFooter,
  dialogHeader,
  dialogTitle,
  field,
  primaryButton,
  primaryButtonStyle,
} from "@/components/chat/mcp-dialog-styles";
import { useAppPreferences } from "@/components/providers/app-preferences-provider";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { apiFetch } from "@/lib/api-client";
import type { McpDiscoveredPrompt, McpServerConfig } from "@/types/mcp";

type Props = {
  server: McpServerConfig;
  /** Puts text in the message box, where the user reviews it before sending. */
  onInsertText: (text: string) => void;
};

const chip =
  "inline-flex max-w-full rounded-full border border-[var(--color-border)] px-2 py-0.5 transition hover:bg-[var(--color-surface-muted)] disabled:opacity-50";
const chipText = "truncate font-mono text-[10px] leading-4 text-[var(--color-text-secondary)]";

export function McpExtras({ server, onInsertText }: Props) {
  const { t } = useAppPreferences();
  const [prompt, setPrompt] = useState<McpDiscoveredPrompt | null>(null);
  const [args, setArgs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const prompts = server.prompts ?? [];
  const resources = server.resources ?? [];

  if (!server.enabled || (prompts.length === 0 && resources.length === 0)) return null;

  async function insert(path: string, payload: Record<string, unknown>) {
    setBusy(true);
    setError(null);
    try {
      const response = await apiFetch(path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ server, ...payload }),
      });
      const data = (await response.json()) as { text?: string; error?: string };
      if (!response.ok) throw new Error(data.error ?? `HTTP ${response.status}`);
      setPrompt(null);
      onInsertText(data.text ?? "");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }

  function selectPrompt(selected: McpDiscoveredPrompt) {
    setError(null);
    setArgs({});
    if (selected.arguments?.length) setPrompt(selected);
    else void insert("/api/mcp/prompt", { name: selected.name });
  }

  const missing = prompt?.arguments?.some((arg) => arg.required && !args[arg.name]?.trim()) ?? false;

  return (
    <div className="mt-2.5 space-y-2">
      {prompts.length > 0 ? (
        <div>
          <p className="mb-1 text-[11px] text-muted-foreground/60">{t("extras.prompts")}</p>
          <div className="flex flex-wrap gap-1.5">
            {prompts.map((item) => (
              <button key={item.name} type="button" className={chip} title={item.description} disabled={busy} onClick={() => selectPrompt(item)}>
                <span className={chipText}>{item.name}</span>
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {resources.length > 0 ? (
        <div>
          <p className="mb-1 text-[11px] text-muted-foreground/60">{t("extras.resources")}</p>
          <div className="flex flex-wrap gap-1.5">
            {resources.map((item) => (
              <button
                key={item.uri}
                type="button"
                className={chip}
                title={item.description ?? item.uri}
                disabled={busy}
                onClick={() => void insert("/api/mcp/resource", { uri: item.uri })}
              >
                <span className={chipText}>{item.name}</span>
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {error && !prompt ? (
        <p role="alert" className="text-[11px] text-[var(--color-error)]">
          {error}
        </p>
      ) : null}

      <Dialog open={prompt !== null} onOpenChange={(open) => !open && setPrompt(null)}>
        <DialogContent className={`max-w-lg ${dialogContent}`}>
          <DialogHeader className={dialogHeader}>
            <DialogTitle className={dialogTitle}>{prompt?.name}</DialogTitle>
            <DialogDescription className={dialogDescription}>{prompt?.description ?? t("extras.arguments")}</DialogDescription>
          </DialogHeader>
          <div className={`space-y-3 ${dialogBody}`}>
            {prompt?.arguments?.map((arg) => (
              <label key={arg.name} className="block text-[12px]">
                <span className="font-mono">
                  {arg.name}
                  {arg.required ? " *" : ""}
                </span>
                {arg.description ? <span className="ml-2 text-muted-foreground">{arg.description}</span> : null}
                <input
                  className={`mt-1 ${field}`}
                  value={args[arg.name] ?? ""}
                  onChange={(event) => setArgs((current) => ({ ...current, [arg.name]: event.target.value }))}
                />
              </label>
            ))}
            {error ? (
              <p role="alert" className="text-[12px] text-[var(--color-error)]">
                {error}
              </p>
            ) : null}
          </div>
          <DialogFooter className={dialogFooter}>
            <Button
              className={primaryButton}
              style={primaryButtonStyle}
              disabled={busy || missing}
              onClick={() => prompt && void insert("/api/mcp/prompt", { name: prompt.name, args })}
            >
              {t("extras.insert")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

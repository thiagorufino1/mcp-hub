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
  DialogTrigger,
} from "@/components/ui/dialog";
import { parseMcpJson, type McpImportResult } from "@/lib/mcp-import";
import type { McpServerConfig } from "@/types/mcp";

type Props = {
  existingNames: string[];
  onImport: (servers: McpServerConfig[]) => void;
};

export function McpImportDialog({ existingNames, onImport }: Props) {
  const { t } = useAppPreferences();
  const [isOpen, setIsOpen] = useState(false);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<McpImportResult | null>(null);

  function handleOpenChange(open: boolean) {
    setIsOpen(open);
    // The pasted file may hold credentials, so nothing is kept after closing.
    setText("");
    setError(null);
    setResult(null);
  }

  async function handleFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (file) setText(await file.text());
  }

  function handleImport() {
    try {
      const parsed = parseMcpJson(text, existingNames);
      onImport(parsed.servers);
      setText("");
      setError(null);
      setResult(parsed);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <button
          type="button"
          className="mt-2 flex h-10 w-full items-center justify-center rounded-lg border border-[var(--color-border)] transition hover:bg-[var(--color-surface-muted)]"
        >
          <span className="text-[13px] font-semibold text-[var(--color-text-secondary)]">{t("import.button")}</span>
        </button>
      </DialogTrigger>
      <DialogContent className={`max-w-lg ${dialogContent}`}>
        <DialogHeader className={dialogHeader}>
          <DialogTitle className={dialogTitle}>{t("import.button")}</DialogTitle>
          <DialogDescription className={dialogDescription}>{t("import.description")}</DialogDescription>
        </DialogHeader>

        <div className={dialogBody}>
        {result ? (
          <div className="space-y-2 text-[13px]" role="status">
            <p>
              {t("import.done")} {result.servers.map((server) => server.name).join(", ") || "0"}
            </p>
            {result.skipped.length > 0 ? (
              <p className="text-[var(--color-error)]">
                {t("import.skipped")} {result.skipped.join(", ")}
              </p>
            ) : null}
            {result.unexpanded.length > 0 ? (
              <p className="text-[var(--color-warning)]">
                {t("import.unexpanded")} {result.unexpanded.join(", ")}
              </p>
            ) : null}
          </div>
        ) : (
          <div className="space-y-3 text-[12px]">
            <input
              type="file"
              accept=".json,application/json"
              aria-label={t("import.file")}
              className="w-full text-[var(--color-text-secondary)] file:mr-3 file:cursor-pointer file:rounded-lg file:border file:border-solid file:border-[var(--color-border)] file:bg-[var(--color-surface)] file:px-3 file:py-1.5 file:text-foreground"
              onChange={(event) => void handleFile(event)}
            />
            <div className="font-mono">
            <textarea
              aria-label="mcp.json"
              className={`app-scroll block h-56 resize-none ${field}`}
              placeholder='{ "mcpServers": { } }'
              spellCheck={false}
              value={text}
              onChange={(event) => setText(event.target.value)}
            />
            </div>
            {error ? (
              <p role="alert" className="text-[12px] text-[var(--color-error)]">
                {error}
              </p>
            ) : null}
          </div>
        )}
        </div>

        <DialogFooter className={dialogFooter}>
          {result ? (
            <Button className={primaryButton} style={primaryButtonStyle} onClick={() => handleOpenChange(false)}>{t("import.close")}</Button>
          ) : (
            <Button className={primaryButton} style={primaryButtonStyle} disabled={!text.trim()} onClick={handleImport}>
              {t("import.confirm")}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

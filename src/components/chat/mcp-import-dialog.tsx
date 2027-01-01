import { useRef, useState } from "react";

import { dialogBody, dialogContent, dialogDescription, dialogFooter, dialogHeader, dialogTitle } from "@/components/chat/mcp-dialog-styles";
import { useAppPreferences } from "@/components/providers/app-preferences-provider";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { JsonEditor } from "@/components/ui/json-editor";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { MCP_EXAMPLE, validateMcpJson, type ImportError } from "@/lib/mcp-import";
import { cn } from "@/lib/utils";

type Props = {
  existingNames: string[];
  /** The server checks the text again, stores the servers disabled and starts nothing. */
  onImport: (text: string) => Promise<{ imported: string[]; unexpanded: string[] }>;
};

export function McpImportDialog({ existingNames, onImport, triggerClassName }: Props & { triggerClassName?: string }) {
  const { t } = useAppPreferences();
  const [isOpen, setIsOpen] = useState(false);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ imported: string[]; unexpanded: string[] } | null>(null);
  const validation = validateMcpJson(text, existingNames);
  const picker = useRef<HTMLInputElement>(null);
  // Which opening of the dialog a request belongs to: a late answer must not show up in the next one.
  const opening = useRef(0);

  function handleOpenChange(open: boolean) {
    setIsOpen(open);
    opening.current += 1;
    setBusy(false);
    // The pasted file may hold credentials, so nothing is kept after closing.
    setText("");
    setError(null);
    setResult(null);
  }

  function describe(problem: ImportError) {
    const where = [
      problem.line === undefined ? "" : `${t("import.line")} ${problem.line}, ${t("import.column")} ${problem.column}`,
      problem.field ?? "",
    ].filter(Boolean);
    return `${where.join(" · ")}${where.length ? ": " : ""}${t(`import.error.${problem.code}`)}`;
  }

  async function handleImport() {
    const current = opening.current;
    setBusy(true);
    setError(null);
    try {
      const parsed = await onImport(text);
      if (current !== opening.current) return;
      setText("");
      setResult(parsed);
    } catch (cause) {
      if (current !== opening.current) return;
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      if (current === opening.current) setBusy(false);
    }
  }

  const tone = validation.status === "valid" ? "bg-[var(--color-success)]" : validation.status === "invalid" ? "bg-destructive" : "bg-muted-foreground/40";

  return (
    <Dialog open={isOpen} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <button
          type="button"
          className={triggerClassName ?? "mt-2 flex h-10 w-full items-center justify-center rounded-lg border border-border transition hover:bg-muted"}
        >
          <span className={triggerClassName ? undefined : "text-[13px] font-semibold text-muted-foreground"}>{t("import.button")}</span>
        </button>
      </DialogTrigger>
      <DialogContent className={`flex max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg flex-col ${dialogContent}`}>
        <DialogHeader className={dialogHeader}>
          <DialogTitle className={dialogTitle}>{t("import.button")}</DialogTitle>
          <DialogDescription className={dialogDescription}>{t("import.description")}</DialogDescription>
        </DialogHeader>

        <div className={`app-scroll min-h-0 flex-1 overflow-y-auto ${dialogBody}`}>
          {result ? (
            <div className="space-y-2 text-ui" role="status">
              <p>
                {t("import.done")} {result.imported.join(", ")}
              </p>
              {result.unexpanded.length > 0 && (
                <p className="text-[var(--color-warning)]">
                  {t("import.unexpanded")} {result.unexpanded.join(", ")}
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-3 text-meta">
              <div className="space-y-1.5">
                <p className="font-semibold uppercase tracking-wide text-muted-foreground">{t("import.examples")}</p>
                <div className="flex items-center gap-2">
                  <span className="min-w-0 flex-1">
                    <span className="text-ui text-foreground">{t("import.example.http")}</span>
                    <span className="block text-muted-foreground">{t("import.example.httpNote")}</span>
                  </span>
                  <Button variant="outline" size="sm" aria-label={`${t("import.example.load")}: Streamable HTTP`} onClick={() => setText(MCP_EXAMPLE)}>
                    {t("import.example.load")}
                  </Button>
                  <CopyButton label={`${t("play.copy")}: Streamable HTTP`} value={() => MCP_EXAMPLE} />
                </div>
              </div>
              {/* The browser words its own file control in its language, so it stays hidden. */}
              <input
                ref={picker}
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={(event) => {
                  void event.target.files?.[0]?.text().then(setText);
                  event.target.value = "";
                }}
              />
              <Button variant="outline" size="sm" onClick={() => picker.current?.click()}>
                {t("import.file")}
              </Button>
              <JsonEditor
                aria-label="mcp.json"
                aria-invalid={validation.status === "invalid"}
                className={cn(validation.status === "valid" && "border-[var(--color-success)]", validation.status === "invalid" && "border-destructive")}
                placeholder='{ "mcpServers": { } }'
                value={text}
                onChange={(event) => setText(event.target.value)}
              />
              <div role="status" data-validation={validation.status} className="flex items-start gap-2 text-ui">
                <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", tone)} />
                <div className="min-w-0 flex-1 break-words">
                  {validation.status === "empty" && <span className="text-muted-foreground">{t("import.empty")}</span>}
                  {validation.status === "valid" && (
                    <>
                      <p>
                        {t("import.valid")} ({validation.count})
                      </p>
                      {validation.renamed.map((item) => (
                        <p key={item.to} className="text-[var(--color-warning)]">
                          {item.from} {t("import.willRename")} {item.to}
                        </p>
                      ))}
                    </>
                  )}
                  {validation.status === "invalid" &&
                    validation.errors.slice(0, 5).map((problem, index) => (
                      <p key={index} className="text-destructive">
                        {describe(problem)}
                      </p>
                    ))}
                </div>
              </div>
              {error && (
                <p role="alert" className="text-ui text-destructive">
                  {error}
                </p>
              )}
            </div>
          )}
        </div>

        <DialogFooter className={dialogFooter}>
          {result ? (
            <Button size="sm" onClick={() => handleOpenChange(false)}>
              {t("import.close")}
            </Button>
          ) : (
            <Button size="sm" disabled={validation.status !== "valid" || busy} onClick={() => void handleImport()}>
              {t("import.confirm")}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

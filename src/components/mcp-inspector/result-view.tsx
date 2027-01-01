"use client";

import { useState, type ReactNode } from "react";

import { useAppPreferences } from "@/components/providers/app-preferences-provider";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { cn } from "@/lib/utils";

export const pretty = (value: unknown) => JSON.stringify(value, null, 2) ?? "";

export function CodeBlock({ text, className }: { text: string; className?: string }) {
  return (
    <pre className={cn("app-scroll max-h-80 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-muted p-2 font-mono text-code", className)}>{text}</pre>
  );
}

export function JsonBlock({ title, value }: { title: string; value: unknown }) {
  return (
    <div>
      <div className="flex items-center justify-between">
        <p className="text-meta text-muted-foreground">{title}</p>
        <CopyButton value={() => pretty(value)} />
      </div>
      <CodeBlock text={pretty(value)} />
    </div>
  );
}

type Content = { type?: string; text?: string; blob?: string; data?: string; mimeType?: string; uri?: string; resource?: Content };

/** What a server sent is shown as text. Only PNG, JPEG, GIF and WebP data is drawn, never HTML. */
export function ContentBlock({ part }: { part: Content }) {
  const inner = part.resource ?? part;
  if (typeof inner.text === "string") return <CodeBlock text={inner.text} />;
  const data = inner.data ?? inner.blob;
  if (data && /^image\/(png|jpeg|gif|webp)$/.test(inner.mimeType ?? "")) {
    // eslint-disable-next-line @next/next/no-img-element -- a data URL, which next/image cannot optimize
    return <img src={`data:${inner.mimeType};base64,${data}`} alt="" className="max-h-80 rounded-lg border border-border" />;
  }
  return <CodeBlock text={pretty(part)} />;
}

/** A response, readable by default and as it arrived on request. */
export function ResultView({ raw, duration, error, children }: { raw: unknown; duration?: number; error?: boolean; children: ReactNode }) {
  const { t } = useAppPreferences();
  const [showRaw, setShowRaw] = useState(false);

  return (
    <section data-result className="space-y-2 rounded-lg border border-border p-3">
      <div className="flex items-center gap-2">
        <span className={cn("size-2 rounded-full", error ? "bg-destructive" : "bg-[var(--color-success)]")} />
        <h3 className="text-ui font-medium">{t(error ? "inspector.failed" : "inspector.result")}</h3>
        {duration !== undefined && <span className="text-meta tabular-nums text-muted-foreground">{duration} ms</span>}
        <span className="flex-1" />
        <Button variant="outline" size="sm" className="h-7 text-meta" aria-pressed={showRaw} onClick={() => setShowRaw((value) => !value)}>
          Raw JSON
        </Button>
        <CopyButton value={() => pretty(raw)} />
      </div>
      {showRaw ? <CodeBlock text={pretty(raw)} /> : children}
    </section>
  );
}

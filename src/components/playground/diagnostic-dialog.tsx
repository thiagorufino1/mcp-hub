"use client";

import { useEffect, useRef, useState } from "react";

import { translateError } from "@/lib/error-messages";
import { useAppPreferences } from "@/components/providers/app-preferences-provider";
import { CopyButton } from "@/components/ui/copy-button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertCircle, CheckCircle2, Circle, LoaderCircle, XCircle } from "@/components/ui/icons";
import { apiPost } from "@/lib/api-client";
import type { Report, StepStatus } from "@/lib/diagnose";
import type { TranslationKey } from "@/lib/i18n";

export type DiagnosisTarget = { name: string; body: Record<string, unknown> };

const LOOK: Record<StepStatus, [typeof Circle, string]> = {
  passed: [CheckCircle2, "text-[var(--color-success)]"],
  failed: [XCircle, "text-destructive"],
  warning: [AlertCircle, "text-[var(--color-warning)]"],
  skipped: [Circle, "text-muted-foreground/40"],
};

type Props = { target: DiagnosisTarget | null; onClose: () => void; onDone?: (report: Report) => void };

/** Opens over whatever started it, which stays as it was underneath. */
export function DiagnosticDialog({ target, onClose, onDone }: Props) {
  const { t, locale } = useAppPreferences();
  const [result, setResult] = useState<{ target: DiagnosisTarget; report?: Report; error?: string } | null>(null);
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  }, [onDone]);

  useEffect(() => {
    if (!target) return;
    let current = true;
    apiPost<Report>("/api/diagnose", target.body).then(
      (report) => {
        if (!current) return;
        setResult({ target, report });
        done.current?.(report);
      },
      (error: Error) => current && setResult({ target, error: error.message }),
    );
    return () => {
      current = false;
    };
  }, [target]);

  // What belongs to an earlier run is not shown for this one.
  const shown = result?.target === target ? result : null;
  const report = shown?.report;
  const label = (key: string) => t(key as TranslationKey);
  const text = () =>
    [
      `${t("diag.title")}: ${target?.name}`,
      report && `${label(`diag.${report.overall}`)} (${report.ms} ms)`,
      ...(report?.steps ?? []).map((step) =>
        [
          `- ${label(`diag.step.${step.id}`)}: ${label(`diag.${step.status}`)}`,
          step.ms === undefined ? "" : ` (${step.ms} ms)`,
          step.cause ? `\n  ${t("diag.probableCause")}: ${label(step.cause)}` : "",
          step.detail ? `\n  ${step.detail.replace(/\n/g, "\n  ")}` : "",
        ].join(""),
      ),
    ]
      .filter(Boolean)
      .join("\n");

  return (
    <Dialog open={target !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-xl flex-col gap-0 overflow-hidden rounded-xl border-border bg-card p-0 shadow-xl sm:rounded-xl">
        <DialogHeader className="shrink-0 border-b border-border px-5 py-3.5 pr-12 text-left">
          <DialogTitle className="text-base font-semibold">{t("diag.title")}</DialogTitle>
          <DialogDescription className="truncate text-ui">{target?.name}</DialogDescription>
        </DialogHeader>
        <div className="app-scroll min-h-0 flex-1 overflow-y-auto p-5 text-ui">
          {!shown && (
            <p role="status" className="flex items-center gap-2 text-muted-foreground">
              <LoaderCircle className="size-4 animate-spin" />
              {t("diag.running")}
            </p>
          )}
          {shown?.error && (
            <p role="alert" className="break-words text-destructive">
              {translateError(shown.error, locale)}
            </p>
          )}
          {report && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p role="status" data-diagnosis={report.overall} className={`font-semibold ${LOOK[report.overall][1]}`}>
                  {label(`diag.${report.overall}`)} <span className="font-normal text-muted-foreground">({report.ms} ms)</span>
                </p>
                <CopyButton value={text} label={t("diag.copy")} />
              </div>
              <ol className="divide-y divide-border rounded-lg border border-border">
                {report.steps.map((step) => {
                  const [Icon, color] = LOOK[step.status];
                  return (
                    <li key={step.id} data-step={step.id} data-status={step.status} className="px-3 py-2">
                      <div className="flex items-center gap-2">
                        <Icon className={`size-4 shrink-0 ${color}`} />
                        <span className="min-w-0 flex-1">{label(`diag.step.${step.id}`)}</span>
                        {step.ms !== undefined && <span className="text-meta tabular-nums text-muted-foreground">{step.ms} ms</span>}
                        <span className={`text-meta ${color === "text-muted-foreground/40" ? "text-muted-foreground" : color}`}>{label(`diag.${step.status}`)}</span>
                      </div>
                      {step.cause && (
                        <p className="mt-1 pl-6 text-meta">
                          {t("diag.probableCause")}: {label(step.cause)}
                        </p>
                      )}
                      {step.detail && (
                        <details className="mt-1 pl-6" open={step.status === "failed"}>
                          <summary className="cursor-pointer rounded text-meta text-muted-foreground hover:text-foreground">{t("diag.details")}</summary>
                          <pre className="app-scroll mt-1 max-h-32 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-muted p-2 font-mono text-code">{step.detail}</pre>
                        </details>
                      )}
                    </li>
                  );
                })}
              </ol>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

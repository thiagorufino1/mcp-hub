"use client";

import { useState } from "react";

import { translateError } from "@/lib/error-messages";
import { LlmConfigDialog } from "@/components/chat/llm-config-dialog";
import { useAppPreferences } from "@/components/providers/app-preferences-provider";
import { ProviderLogo } from "@/components/setup/provider-logo";
import { getProviderMeta } from "@/components/setup/provider-selector";
import { Button } from "@/components/ui/button";
import { IconAction } from "@/components/ui/icon-action";
import { Diagnose, PencilLine, Plus, Trash2 } from "@/components/ui/icons";
import { modelName } from "@/lib/model-configs";
import type { ModelEntry } from "@/lib/store";
import { cn } from "@/lib/utils";

import { ConfirmAction } from "./confirm-action";
import { DiagnosticDialog, type DiagnosisTarget } from "./diagnostic-dialog";
import type { Models } from "./use-models";

export function ModelsManager({ models }: { models: Models }) {
  const { t, locale } = useAppPreferences();
  const [form, setForm] = useState<{ entry: ModelEntry | null } | null>(null);
  const [diagnosis, setDiagnosis] = useState<(DiagnosisTarget & { id: string }) | null>(null);

  function status(entry: ModelEntry) {
    const test = models.tests[entry.id];
    if (!test) return { label: t("models.untested"), dot: "bg-muted-foreground/40" };
    if (test.status === "testing") return { label: t("play.validating"), dot: "animate-pulse bg-[var(--color-warning)]" };
    if (test.status === "ok") return { label: t("sidebar.connected"), dot: "bg-[var(--color-success)]" };
    return { label: t("sidebar.testFailed"), dot: "bg-destructive", error: test.error };
  }

  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <Button size="sm" onClick={() => setForm({ entry: null })}>
          <Plus />
          {t("models.add")}
        </Button>
      </div>

      {models.entries.length === 0 && <p className="py-6 text-center text-ui text-muted-foreground">{t("models.empty")}</p>}

      <ul className="space-y-2">
        {models.entries.map((entry) => {
          const meta = getProviderMeta(entry.config.provider);
          const state = status(entry);
          return (
            <li key={entry.id} data-model={entry.name} className="rounded-xl border border-border">
              <div className="flex items-center gap-3 px-3 py-2.5">
                {meta && <ProviderLogo provider={meta.id} flat className="size-8 shrink-0 rounded-lg" iconClassName="size-5" />}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-ui font-medium">
                    {entry.name}
                    {entry.id === models.selectedId && <span className="ml-2 rounded-full bg-muted px-2 py-0.5 text-meta font-normal text-muted-foreground">{t("models.inUse")}</span>}
                  </p>
                  <p className="truncate text-meta text-muted-foreground">
                    {meta?.name} · <span className="font-mono">{modelName(entry.config)}</span>
                  </p>
                </div>
                <p role="status" className="flex shrink-0 items-center gap-1.5 text-meta text-muted-foreground">
                  <span className={cn("size-2 rounded-full", state.dot)} />
                  {state.label}
                </p>
                <div className="flex shrink-0">
                  <IconAction label={`${t("diag.action")}: ${entry.name}`} onClick={() => setDiagnosis({ id: entry.id, name: entry.name, body: { kind: "model", id: entry.id } })}>
                    <Diagnose className="size-4" />
                  </IconAction>
                  <IconAction label={`${t("play.edit")}: ${entry.name}`} onClick={() => setForm({ entry })}>
                    <PencilLine className="size-4" />
                  </IconAction>
                  <ConfirmAction
                    subject={`${t("play.remove")}: ${entry.name}`}
                    onConfirm={() => void models.remove(entry.id)}
                    trigger={
                      <IconAction label={`${t("play.remove")}: ${entry.name}`}>
                        <Trash2 className="size-4" />
                      </IconAction>
                    }
                  />
                </div>
              </div>
              {state.error && (
                <p role="alert" className="app-scroll max-h-24 overflow-y-auto break-words border-t border-border px-3 py-2 text-meta text-destructive">
                  {translateError(state.error, locale)}
                </p>
              )}
            </li>
          );
        })}
      </ul>


      <DiagnosticDialog
        target={diagnosis}
        onClose={() => setDiagnosis(null)}
        onDone={(report) => {
          const failed = report.steps.find((step) => step.status === "failed");
          if (diagnosis) models.record(diagnosis.id, failed ? { status: "error", error: failed.detail } : { status: "ok" });
        }}
      />

      <LlmConfigDialog
        isOpen={form !== null}
        onClose={() => setForm(null)}
        initialConfig={form?.entry?.config ?? null}
        initialName={form?.entry?.name ?? ""}
        configId={form?.entry?.id}
        withName
        onSave={(config, name) => models.save({ id: form?.entry?.id, name, config })}
      />
    </div>
  );
}

"use client";

import { translateError } from "@/lib/error-messages";
import { CheckCircle2, Diagnose, LoaderCircle, PencilLine } from "@/components/ui/icons";
import { useState, useEffect } from "react";

import { useAppPreferences } from "@/components/providers/app-preferences-provider";
import { ProviderForm, buildLLMConfig } from "@/components/setup/provider-form";
import { ProviderLogo } from "@/components/setup/provider-logo";
import { PROVIDERS } from "@/components/setup/provider-selector";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import type { LLMConfig } from "@/types/llm-config";
import { DiagnosticDialog, type DiagnosisTarget } from "@/components/playground/diagnostic-dialog";

type Props = {
  initialConfig?: LLMConfig | null;
  /** Of the configuration being edited: lets a test use the key the server already has. */
  configId?: string;
  /** Asks for a name, for the places that keep more than one configuration. */
  withName?: boolean;
  initialName?: string;
  isOpen: boolean;
  onClose: () => void;
  onSave: (config: LLMConfig, name: string) => Promise<void>;
};

export function LlmConfigDialog({ initialConfig, configId, withName, initialName = "", isOpen, onClose, onSave }: Props) {
  const { t, locale } = useAppPreferences();
  const [selectedProvider, setSelectedProvider] = useState<LLMConfig["provider"] | null>(
    initialConfig?.provider ?? null,
  );
  const [fieldValues, setFieldValues] = useState<Record<string, string>>(
    (initialConfig as unknown as Record<string, string>) ?? {},
  );
  const [name, setName] = useState(initialName);
  const [diagnosis, setDiagnosis] = useState<DiagnosisTarget | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setSelectedProvider(initialConfig?.provider ?? null);
      setFieldValues((initialConfig as unknown as Record<string, string>) ?? {});
      setName(initialName);
      setError(null);
    }
  }, [isOpen, initialConfig, initialName]);

  function handleProviderSelect(provider: LLMConfig["provider"]) {
    setSelectedProvider(provider);
    setFieldValues((current) => (current.provider === provider ? current : {}));
    setError(null);
  }

  function handleFieldChange(key: string, value: string) {
    setFieldValues((current) => ({ ...current, [key]: value }));
    setError(null);
  }

  function handleDiagnose() {
    if (!selectedProvider) return;
    const llmConfig = buildLLMConfig(selectedProvider, fieldValues);
    if (!llmConfig) {
      setError(t("sidebar.fillBeforeTest"));
      return;
    }
    setError(null);
    setDiagnosis({ name: name.trim() || initialName || selectedProvider, body: { kind: "model", id: configId, config: llmConfig } });
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!selectedProvider) return;
    const llmConfig = buildLLMConfig(selectedProvider, fieldValues);
    if (!llmConfig) {
      setError(t("sidebar.fillBeforeSave"));
      return;
    }

    setIsSaving(true);
    setError(null);
    try {
      await onSave(llmConfig, name);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : t("sidebar.saveFailed"));
    } finally {
      setIsSaving(false);
    }
  }

  const canSave = selectedProvider && buildLLMConfig(selectedProvider, fieldValues) !== null;

  return (
    <Dialog open={isOpen} onOpenChange={(open) => { if (!open && !isSaving) onClose(); }}>
      <DialogContent className="flex max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-2xl flex-col gap-0 overflow-hidden rounded-xl border border-border bg-card p-0 shadow-xl sm:rounded-xl">
        <DialogHeader className="shrink-0 border-b border-border px-6 py-4 pr-12">
          <DialogTitle className="text-base font-semibold text-foreground">
            {initialConfig ? t("llm.editTitle") : t("llm.addTitle")}
          </DialogTitle>
          <DialogDescription className="pt-1 text-[13px] text-muted-foreground">
            {t("llm.description")}
          </DialogDescription>
        </DialogHeader>

        <form className="flex min-h-0 flex-1 flex-col" onSubmit={handleSubmit}>
          <div className="app-scroll flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-6 py-5">
          <div className="space-y-2">
            <Label className="text-xs font-medium text-muted-foreground">{t("llm.provider")}</Label>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
              {PROVIDERS.map((provider) => {
                const isSelected = selectedProvider === provider.id;
                return (
                  <button
                    key={provider.id}
                    type="button"
                    onClick={() => handleProviderSelect(provider.id)}
                    aria-pressed={isSelected}
                    className={cn(
                      "flex min-h-[92px] flex-col items-center justify-center rounded-xl border px-2 py-3 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      isSelected ? "border-primary bg-primary/10 ring-1 ring-primary" : "border-border hover:bg-muted",
                    )}
                  >
                    <ProviderLogo
                      provider={provider.id}
                      className="mb-2 size-10 rounded-lg border-0 bg-transparent"
                      iconClassName="size-7"
                    />
                    <span
                      className={cn(
                        "w-full text-[12px] font-semibold leading-tight",
                        isSelected ? "text-foreground" : "text-muted-foreground"
                      )}
                    >
                      {provider.shortName}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {selectedProvider && (
            <div className="space-y-4">
               {withName && (
                 <div className="flex flex-col gap-1.5">
                   <Label htmlFor="config-name" className="text-ui font-medium">{t("models.name")}</Label>
                   <Input id="config-name" value={name} maxLength={60} placeholder={t("models.namePlaceholder")} autoComplete="off" onChange={(event) => setName(event.target.value)} className="h-9 text-ui" />
                 </div>
               )}
               <ProviderForm provider={selectedProvider} values={fieldValues} onChange={handleFieldChange} />
            </div>
          )}
          </div>

          {/* Outside the scrolling area: the result of a test and the actions never slide out of view. */}
          <div className="shrink-0 space-y-3 border-t border-border px-6 py-4">
          {error && (
            <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-[var(--color-error-soft)] bg-[var(--color-error-soft)] p-3 text-[13px] text-[var(--color-error)]">
              <span className="mt-1.5 flex-none size-1.5 shrink-0 rounded-full bg-[var(--color-error)]" />
              <div className="app-scroll max-h-24 flex-1 overflow-y-auto break-words font-mono text-[12px] leading-5">
                {translateError(error, locale)}
              </div>
            </div>
          )}

          <DialogFooter className="items-center justify-between gap-3 sm:flex-row sm:justify-between">
            <p className="text-[12px] text-muted-foreground">{selectedProvider && !canSave ? t("llm.fillAll") : ""}</p>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleDiagnose}
                disabled={!canSave}
              >
                <Diagnose className="size-4" />
                {t("diag.action")}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onClose}
                disabled={isSaving}
              >
                {t("sidebar.cancel")}
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={isSaving || !canSave}
              >
                {isSaving ? <LoaderCircle className="size-4 animate-spin" /> : initialConfig ? <PencilLine className="size-4" /> : <CheckCircle2 className="size-4" />}
                {isSaving ? t("sidebar.saving") : initialConfig ? t("sidebar.save") : t("sidebar.add")}
              </Button>
            </div>
          </DialogFooter>
          </div>
        </form>
        <DiagnosticDialog target={diagnosis} onClose={() => setDiagnosis(null)} />
      </DialogContent>
    </Dialog>
  );
}

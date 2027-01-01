"use client";

import { useRef, useState, type ChangeEvent } from "react";

import { useAppPreferences } from "@/components/providers/app-preferences-provider";
import { useTheme } from "@/components/providers/theme-provider";
import type { SystemPrompt } from "@/components/chat/system-prompt-section";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { MAX_BACKUP_SIZE } from "@/lib/backup-limit";
import { apiPost } from "@/lib/api-client";
import type { BackupPreview } from "@/lib/backup";
import { translate, type TranslationKey } from "@/lib/i18n";

type Restored = {
  models: string[];
  servers: string[];
  needsSecrets: string[];
  prompts: SystemPrompt[];
  activePromptId: string | null;
  preferences: { locale?: "en" | "pt-BR"; theme?: "light" | "dark" | "system" };
};

type Props = {
  prompts: SystemPrompt[];
  activePromptId: string | null;
  onPrompts: (prompts: SystemPrompt[], activeId: string | null) => void;
  /** Reads the models and servers again after an import. */
  onRestored: () => void;
};

const MIN_PASSWORD = 8;

export function BackupPanel({ prompts, activePromptId, onPrompts, onRestored }: Props) {
  const { locale, setLocale, t } = useAppPreferences();
  const { theme, setTheme } = useTheme();
  const [exportPassword, setExportPassword] = useState("");
  const [password, setPassword] = useState("");
  const [content, setContent] = useState("");
  const [preview, setPreview] = useState<BackupPreview | null>(null);
  const [replace, setReplace] = useState<string[]>([]);
  const [restoreAllow, setRestoreAllow] = useState(false);
  const [restoreSignIns, setRestoreSignIns] = useState(false);
  const [trustAddresses, setTrustAddresses] = useState(false);
  const [replacePrompts, setReplacePrompts] = useState(false);
  const [restorePreferences, setRestorePreferences] = useState(true);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const picker = useRef<HTMLInputElement>(null);

  // The server answers known problems with a translation key.
  const explain = (error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    return message.startsWith("backup.") ? t(message as TranslationKey) : message;
  };

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setNotice(null);
    try {
      await action();
    } catch (error) {
      setNotice({ ok: false, text: explain(error) });
    } finally {
      setBusy(false);
    }
  }

  const exportFile = () =>
    run(async () => {
      const data = await apiPost<{ content: string }>("/api/backup", {
        action: "export",
        password: exportPassword || undefined,
        extras: { prompts, activePromptId, preferences: { locale, theme } },
      });
      const link = document.createElement("a");
      link.href = URL.createObjectURL(new Blob([data.content], { type: "application/json" }));
      link.download = `mcp-playground-backup-${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      URL.revokeObjectURL(link.href);
      setExportPassword("");
      setNotice({ ok: true, text: t("backup.exported") });
    });

  const choose = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    void run(async () => {
      setPreview(null);
      if (file.size > MAX_BACKUP_SIZE) throw new Error("backup.invalid");
      const text = await file.text();
      setPreview(await apiPost<BackupPreview>("/api/backup", { action: "preview", content: text }));
      setContent(text);
      setReplace([]);
      setRestoreAllow(false);
      setRestoreSignIns(false);
      setTrustAddresses(false);
      setReplacePrompts(false);
      setPassword("");
    });
  };

  const importFile = () =>
    run(async () => {
      const data = await apiPost<Restored>("/api/backup", { action: "import", content, password: password || undefined, replace, restoreAllow, restoreSignIns, trustAddresses });
      if (data.prompts.length && replacePrompts) onPrompts(data.prompts, data.activePromptId);
      if (restorePreferences) {
        if (data.preferences.locale) setLocale(data.preferences.locale);
        if (data.preferences.theme) setTheme(data.preferences.theme);
      }
      onRestored();
      setPreview(null);
      setContent("");
      setPassword("");
      // In the language just restored, which the screen has not switched to yet.
      const words = (key: TranslationKey) => translate((restorePreferences && data.preferences.locale) || locale, key);
      const missing = data.needsSecrets.length ? ` ${words("backup.missing")}: ${data.needsSecrets.join(", ")}.` : "";
      setNotice({
        ok: true,
        text: `${words("backup.imported")}: ${words("play.models")} ${data.models.length}, ${words("play.mcp")} ${data.servers.length}.${missing}`,
      });
    });

  // Only the models that would be written need the yes.
  const askAddress = preview?.models.some((entry) => entry.newAddress && (entry.conflict === null || replace.includes(entry.key))) ?? false;
  const groups = preview
    ? ([
        [t("play.models"), preview.models],
        [t("play.mcp"), preview.servers],
      ] as const)
    : [];

  return (
    <div className="space-y-4 text-ui">
      <section className="space-y-2 rounded-xl border border-border p-4">
        <h3 className="font-semibold">{t("backup.export")}</h3>
        <p className="text-muted-foreground">{t("backup.exportNote")}</p>
        <div className="flex flex-wrap items-center gap-2">
          <Input
            type="password"
            autoComplete="new-password"
            value={exportPassword}
            onChange={(event) => setExportPassword(event.target.value)}
            placeholder={t("backup.passwordOptional")}
            aria-label={t("backup.passwordOptional")}
            className="max-w-sm"
          />
          <Button size="sm" disabled={busy || (exportPassword.length > 0 && exportPassword.length < MIN_PASSWORD)} onClick={exportFile}>
            {t("backup.export")}
          </Button>
        </div>
        <p className="text-meta text-muted-foreground">{exportPassword ? t("backup.withSecrets") : t("backup.withoutSecrets")}</p>
      </section>

      <section className="space-y-3 rounded-xl border border-border p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-semibold">{t("backup.import")}</h3>
            <p className="text-muted-foreground">{t("backup.importNote")}</p>
          </div>
          <Button size="sm" variant="outline" disabled={busy} onClick={() => picker.current?.click()}>
            {t("backup.choose")}
          </Button>
          <input ref={picker} type="file" accept="application/json,.json" className="hidden" onChange={choose} />
        </div>

        {preview && (
          <div className="space-y-3" data-backup-preview>
            {groups.map(
              ([title, entries]) =>
                entries.length > 0 && (
                  <div key={title}>
                    <h4 className="mb-1 text-meta font-semibold uppercase tracking-wide text-muted-foreground">{title}</h4>
                    <ul className="divide-y divide-border rounded-lg border border-border">
                      {entries.map((entry) => (
                        <li key={entry.key} className="flex items-center gap-3 px-3 py-2">
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-medium">{entry.name}</p>
                            <p className="break-all font-mono text-meta text-muted-foreground">{entry.detail}</p>
                          </div>
                          {entry.conflict === null ? (
                            <span className="text-meta text-[var(--color-success)]">{t("backup.new")}</span>
                          ) : (
                            <Toggle
                              label={`${t("backup.replace")} "${entry.conflict}"`}
                              checked={replace.includes(entry.key)}
                              onChange={(on) => setReplace(on ? [...replace, entry.key] : replace.filter((item) => item !== entry.key))}
                            />
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                ),
            )}
            {preview.allowList.length > 0 && (
              <div className="space-y-1">
                <Toggle label={`${t("backup.restoreAllow")} (${preview.allowList.length})`} checked={restoreAllow} onChange={setRestoreAllow} />
                <p className="app-scroll max-h-24 overflow-auto break-words font-mono text-meta text-muted-foreground">{preview.allowList.join(", ")}</p>
              </div>
            )}
            {preview.signIns && <Toggle label={t("backup.restoreSignIns")} checked={restoreSignIns} onChange={setRestoreSignIns} />}
            {askAddress && <Toggle label={t("backup.trustAddresses")} checked={trustAddresses} onChange={setTrustAddresses} />}
            {preview.prompts > 0 && (
              <div className="space-y-1">
                <Toggle label={t(prompts.length > 0 ? "backup.replacePrompt" : "backup.usePrompt")} checked={replacePrompts} onChange={setReplacePrompts} />
                {preview.promptTexts.map((content, index) => (
                  <pre key={index} className="app-scroll max-h-32 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-muted p-2 font-mono text-meta">{content}</pre>
                ))}
              </div>
            )}
            <Toggle label={t("backup.preferences")} checked={restorePreferences} onChange={setRestorePreferences} />
            <div className="flex flex-wrap items-center gap-2">
              {preview.encrypted && (
                <Input
                  type="password"
                  autoComplete="off"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder={t("backup.password")}
                  aria-label={t("backup.password")}
                  className="max-w-sm"
                />
              )}
              <Button size="sm" disabled={busy || (preview.encrypted && !password) || (askAddress && !trustAddresses)} onClick={importFile}>
                {t("backup.import")}
              </Button>
            </div>
          </div>
        )}
      </section>

      {notice && (
        <p role={notice.ok ? "status" : "alert"} className={notice.ok ? "text-[var(--color-success)]" : "text-destructive"}>
          {notice.text}
        </p>
      )}
    </div>
  );
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (on: boolean) => void }) {
  return (
    <div className="flex items-center gap-2">
      <Switch checked={checked} onCheckedChange={onChange} aria-label={label} />
      <span>{label}</span>
    </div>
  );
}

"use client";

import { useState } from "react";

import { PromptDialog, type SystemPrompt } from "@/components/chat/system-prompt-section";
import { useAppPreferences } from "@/components/providers/app-preferences-provider";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { ChevronRight, PencilLine, Plus, Trash2 } from "@/components/ui/icons";
import { defaultSystemPrompt } from "@/lib/system-prompt";

import { ConfirmAction } from "./confirm-action";

type Props = {
  prompts: SystemPrompt[];
  activePromptId: string | null;
  onSave: (prompts: SystemPrompt[], activeId: string | null) => void;
};

export function PromptPanel({ prompts, activePromptId, onSave }: Props) {
  const { t } = useAppPreferences();
  const [dialog, setDialog] = useState<"add" | "edit" | null>(null);
  const prompt = prompts.find((item) => item.id === activePromptId) ?? prompts[0] ?? null;
  const active = prompt !== null && prompt.id === activePromptId;

  return (
    <div className="space-y-3">
      <PromptDialog
        key={dialog ?? "closed"}
        state={dialog === "edit" && prompt ? { mode: "edit", prompt } : { mode: dialog === "add" ? "add" : "closed" }}
        onClose={() => setDialog(null)}
        onSave={(payload) => {
          if (dialog === "edit" && prompt) {
            onSave(prompts.map((item) => (item.id === prompt.id ? { ...prompt, ...payload } : item)), activePromptId ?? prompt.id);
          } else {
            const created = { id: `sp-${crypto.randomUUID()}`, ...payload };
            onSave([...prompts, created], created.id);
          }
        }}
      />

      {!prompt ? (
        <>
          <div className="flex justify-end">
            <Button size="sm" onClick={() => setDialog("add")}>
              <Plus />
              {t("sidebar.addPrompt")}
            </Button>
          </div>
          <p className="py-6 text-center text-ui text-muted-foreground">{t("play.promptEmpty")}</p>
        </>
      ) : (
        <div className="rounded-xl border border-border">
          <div className="flex items-center gap-2 border-b border-border px-3 py-2 text-meta">
            <span className={active ? "size-2 rounded-full bg-[var(--color-success)]" : "size-2 rounded-full bg-muted-foreground/40"} />
            <span className="flex-1 text-muted-foreground">{t(active ? "play.promptOn" : "play.promptOff")}</span>
            {!active && (
              <Button variant="outline" size="sm" className="h-7" onClick={() => onSave(prompts, prompt.id)}>
                {t("play.use")}
              </Button>
            )}
          </div>
          <p className="app-scroll max-h-64 overflow-y-auto whitespace-pre-wrap break-words px-3 py-2 text-ui">{prompt.content}</p>
          <div className="flex gap-1.5 border-t border-border px-3 py-2">
            <Button variant="outline" size="sm" onClick={() => setDialog("edit")}>
              <PencilLine className="size-3.5" />
              {t("play.edit")}
            </Button>
            <ConfirmAction
              subject={t("sidebar.removePrompt")}
              onConfirm={() => onSave(prompts.filter((item) => item.id !== prompt.id), active ? null : activePromptId)}
              trigger={
                <Button variant="destructive" size="sm">
                  <Trash2 />
                  {t("play.remove")}
                </Button>
              }
            />
          </div>
        </div>
      )}

      <DefaultPrompt />
    </div>
  );
}

/** What the app always sends before the user's own prompt, and what it adds about MCP servers. */
function DefaultPrompt() {
  const { locale, t } = useAppPreferences();
  const text = defaultSystemPrompt(locale);
  return (
    // The copy button sits over the header, not inside it: a button cannot hold another control.
    <div className="relative">
    <details className="group rounded-xl border border-border">
      <summary className="flex cursor-pointer list-none items-center gap-2 rounded-xl py-2 pl-3 pr-12 text-ui">
        <ChevronRight className="size-4 text-muted-foreground transition group-open:rotate-90" />
        <span className="flex-1">{t("prompt.default")}</span>
      </summary>
      <div className="space-y-2 border-t border-border px-3 py-2">
        <p className="text-meta text-muted-foreground">{t("prompt.order")}</p>
        <pre className="app-scroll max-h-56 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-muted p-2 font-mono text-code">{text}</pre>
      </div>
    </details>
    <div className="absolute right-2 top-1">
      <CopyButton label={t("prompt.copyDefault")} value={() => text} />
    </div>
    </div>
  );
}

"use client";

import { CheckCircle2, PencilLine } from "@/components/ui/icons";
import { useState } from "react";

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
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export type SystemPrompt = {
  id: string;
  name: string;
  content: string;
};

type DialogState = { mode: "closed" } | { mode: "add" } | { mode: "edit"; prompt: SystemPrompt };

export function PromptDialog({
  state,
  onClose,
  onSave,
}: {
  state: DialogState;
  onClose: () => void;
  onSave: (payload: { name: string; content: string }) => void;
}) {
  const { t } = useAppPreferences();
  const isOpen = state.mode !== "closed";
  const initial = state.mode === "edit" ? state.prompt : null;
  const [content, setContent] = useState(initial?.content ?? "");

  function handleOpenChange(open: boolean) {
    if (!open) onClose();
  }

  function handleSave() {
    const trimmed = content.trim();
    if (!trimmed) return;
    const autoName = trimmed.slice(0, 48).replace(/\n[\s\S]*/, "").trim() || t("sidebar.promptTitle");
    onSave({ name: autoName, content: trimmed });
    onClose();
  }

  return (
    <Dialog open={isOpen} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-lg gap-0 overflow-hidden rounded-xl border-border bg-card p-0 shadow-xl sm:rounded-xl">
        <DialogHeader className="border-b border-border px-6 py-4">
          <DialogTitle className="text-base font-semibold text-foreground">{t("sidebar.promptDialogTitle")}</DialogTitle>
          <DialogDescription className="text-[13px] text-muted-foreground">
            {t("sidebar.promptDialogDescription")}
          </DialogDescription>
        </DialogHeader>

        <div className="px-6 py-5">
          <div className="space-y-1.5">
            <Label htmlFor="prompt-content" className="text-xs font-medium text-muted-foreground">
              {t("sidebar.promptField")}
            </Label>
            <Textarea
              id="prompt-content"
              className="min-h-[200px] resize-none rounded-lg border-input bg-background text-[13px] leading-5"
              placeholder={t("sidebar.promptPlaceholder")}
              value={content}
              onChange={(e) => setContent(e.target.value)}
            />
          </div>
        </div>

        <DialogFooter className="gap-2 border-t border-border px-6 py-4">
          <Button
            variant="outline"
            size="sm"
            onClick={onClose}
          >
            {t("sidebar.cancel")}
          </Button>
          <Button
            size="sm"
            disabled={!content.trim()}
            onClick={handleSave}
          >
            {state.mode === "edit" ? <PencilLine className="size-4" /> : <CheckCircle2 className="size-4" />}
            {state.mode === "edit" ? t("sidebar.save") : t("sidebar.add")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

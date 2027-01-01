"use client";

import { useState, type ReactNode } from "react";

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

/** Asks before removing something. The trigger is the button the caller passes in. */
export function ConfirmAction({ trigger, subject, onConfirm }: { trigger: ReactNode; subject: string; onConfirm: () => void }) {
  const { t } = useAppPreferences();
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-w-sm gap-3 rounded-xl border-border bg-card p-5 sm:rounded-xl">
        <DialogHeader>
          <DialogTitle className="text-panel font-semibold">{t("play.confirmTitle")}</DialogTitle>
          <DialogDescription className="break-words text-ui">
            {subject}. {t("play.confirmNote")}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="gap-2">
          <Button variant="outline" size="sm" onClick={() => setOpen(false)}>
            {t("sidebar.cancel")}
          </Button>
          <Button
            variant="destructive"
            size="sm"
            onClick={() => {
              setOpen(false);
              onConfirm();
            }}
          >
            {t("play.remove")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

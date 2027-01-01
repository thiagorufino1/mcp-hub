"use client";

import { useRef, type ReactNode } from "react";

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

type Props = { title: string; description: string; onClose: () => void; children: ReactNode };

/** The window of each manager: centered over the chat, with its own scrolling body. All share one width. */
export function ManagerDialog({ title, description, onClose, children }: Props) {
  const opener = useRef<HTMLElement | null>(null);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        className="flex max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-5xl flex-col gap-0 overflow-hidden rounded-xl border-border bg-card p-0 shadow-xl sm:rounded-xl"
        // It is opened by state, not by a Radix trigger, so the focus is returned by hand.
        onOpenAutoFocus={() => void (opener.current = document.activeElement as HTMLElement | null)}
        onCloseAutoFocus={(event) => {
          if (!opener.current?.isConnected) return;
          event.preventDefault();
          opener.current.focus();
        }}
      >
        <DialogHeader className="shrink-0 border-b border-border px-5 py-3.5 pr-12 text-left">
          <DialogTitle className="text-base font-semibold">{title}</DialogTitle>
          <DialogDescription className="text-ui">{description}</DialogDescription>
        </DialogHeader>
        <div className="app-scroll min-h-0 flex-1 overflow-y-auto p-5">{children}</div>
      </DialogContent>
    </Dialog>
  );
}

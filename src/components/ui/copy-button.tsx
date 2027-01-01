"use client";

import { useState } from "react";

import { useAppPreferences } from "@/components/providers/app-preferences-provider";
import { IconAction } from "@/components/ui/icon-action";
import { Check, Copy } from "@/components/ui/icons";

/** The copy action used everywhere: same icon, size, tooltip and confirmation. */
export function CopyButton({ value, label, disabled, className }: { value: () => string; label?: string; disabled?: boolean; className?: string }) {
  const { t } = useAppPreferences();
  const [copied, setCopied] = useState(false);

  return (
    <IconAction
      label={copied ? t("play.copied") : (label ?? t("play.copy"))}
      disabled={disabled}
      className={className}
      data-copied={copied || undefined}
      onClick={() => {
        void navigator.clipboard.writeText(value()).then(() => {
          setCopied(true);
          window.setTimeout(() => setCopied(false), 2000);
        });
      }}
    >
      {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
    </IconAction>
  );
}

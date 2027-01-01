"use client";

import { useAuiState } from "@assistant-ui/react";
import { useContext, useEffect } from "react";

import { translateError } from "@/lib/error-messages";
import { splitToolName } from "@/lib/tool-policy";
import { useAppPreferences } from "@/components/providers/app-preferences-provider";
import { CopyButton } from "@/components/ui/copy-button";
import { ChartBar } from "@/components/ui/icons";
import { errorText } from "@/lib/error-text";
import { conversationText } from "@/lib/conversation-text";
import { summarizeRuns, type Call, type Run, type Runs, type UsageSummary } from "@/lib/session-usage";

import { ToolContext } from "./tool-card";

export const messageRuns = (custom: unknown) => (custom as { runs?: Runs } | undefined)?.runs;

/** Reports every run seen in the conversation. Lives inside the runtime provider and renders nothing. */
export function UsageTracker({ onRuns }: { onRuns: (runs: Runs) => void }) {
  const messages = useAuiState((state) => state.thread.messages);
  const { lookup } = useContext(ToolContext);
  const { locale } = useAppPreferences();
  useEffect(() => {
    for (const message of messages) {
      if (message.role !== "assistant") continue;
      const runs = messageRuns(message.metadata?.custom);
      const failed = message.status?.type === "incomplete" && message.status.reason === "error" ? message.status.error : undefined;
      const error = failed === undefined ? undefined : translateError(errorText(failed), locale);
      const calls: Record<string, Call> = {};
      for (const part of message.content) {
        if (part.type !== "tool-call" || part.result === undefined) continue;
        const ref = lookup(part.toolName);
        const output = part.result as { text?: string; durationMs?: number; isError?: boolean } | string;
        const details = typeof output === "object" ? output : undefined;
        calls[part.toolCallId] = {
          server: ref?.server.name ?? splitToolName(part.toolName).server,
          tool: ref?.tool.name ?? splitToolName(part.toolName).tool,
          durationMs: details?.durationMs,
          error: part.isError || details?.isError ? translateError(errorText(details?.text ?? output), locale).slice(0, 500) : undefined,
        };
      }

      const entries = Object.entries(runs ?? {});
      if (entries.length === 0) {
        if (error) onRuns({ [message.id]: { at: message.createdAt?.getTime(), error, rejected: true, calls } });
        continue;
      }
      // The calls and the error of a reply belong to its last request.
      const [lastId, last] = entries[entries.length - 1] as [string, Run];
      onRuns({ ...runs, [lastId]: { ...last, ...(Object.keys(calls).length ? { calls } : {}), ...(error ? { error } : {}) } });
    }
  }, [messages, onRuns, lookup, locale]);
  return null;
}

/** "1.354 tokens", with "parcial" when a call went without a figure, or "não informado". */
export function useTokenText() {
  const { locale, t } = useAppPreferences();
  return (summary: UsageSummary, running: boolean) => {
    if (summary.totalTokens === undefined) return running ? "… tokens" : t("play.usageUnknown");
    const partial = summary.incomplete && !running ? ` (${t("play.usagePartial")})` : "";
    return `${summary.totalTokens.toLocaleString(locale)} tokens${partial}`;
  };
}

export function SessionTokens({ runs, onClick, className }: { runs: Runs; onClick: () => void; className: string }) {
  const tokenText = useTokenText();
  const running = useAuiState((state) => state.thread.isRunning);
  return (
    <button type="button" className={className} onClick={onClick}>
      <ChartBar className="size-4" />
      {tokenText(summarizeRuns(runs), running)}
    </button>
  );
}

/** Copies everything said so far, not only the last reply. */
export function CopyConversation() {
  const { t } = useAppPreferences();
  const { lookup } = useContext(ToolContext);
  const messages = useAuiState((state) => state.thread.messages);
  const text = () =>
    conversationText(
      messages,
      {
        user: t("conversation.you"),
        assistant: t("conversation.assistant"),
        tool: t("conversation.tool"),
        args: t("play.args"),
        result: t("play.result"),
        attachment: t("conversation.attachment"),
        chart: t("conversation.chart"),
      },
      (name) => {
        const ref = lookup(name);
        return ref ? `${ref.server.name} · ${ref.tool.name}` : name;
      },
    );

  return messages.length === 0 ? null : <CopyButton label={t("conversation.copy")} value={text} />;
}

"use client";

import {
  ActionBarPrimitive,
  AttachmentPrimitive,
  AuiIf,
  ComposerPrimitive,
  ErrorPrimitive,
  MessagePrimitive,
  ThreadPrimitive,
  useAuiState,
  type TextMessagePartProps,
} from "@assistant-ui/react";
import { memo, type ReactNode } from "react";

import { MarkdownContent } from "@/components/chat/markdown-content";
import { useAppPreferences } from "@/components/providers/app-preferences-provider";
import { Copy, Mic, Plus, RefreshCw, SendHorizontal, Square, X } from "@/components/ui/icons";
import { ToolCard } from "./tool-card";

const DICTATION_OK_KEY = "mcp-hub-dictation-ok";
const iconButton = "inline-flex size-8 items-center justify-center rounded-full text-muted-foreground transition hover:bg-muted hover:text-foreground disabled:opacity-40";

const Text = memo(function Text({ text }: TextMessagePartProps) {
  return <MarkdownContent content={text} />;
});

function File({ filename }: { filename?: string }) {
  return <span className="rounded-md border border-border px-2 py-1 text-xs">{filename ?? "file"}</span>;
}

function Image({ image }: { image: string }) {
  // Attached by the user in this session: a data URL, never a remote address.
  // eslint-disable-next-line @next/next/no-img-element
  return image.startsWith("data:") ? <img src={image} alt="" className="max-h-48 rounded-lg" /> : null;
}

function UserMessage() {
  return (
    <MessagePrimitive.Root className="flex flex-col items-end gap-1 py-2">
      <div className="max-w-[80%] whitespace-pre-wrap break-words rounded-2xl bg-muted px-4 py-2 text-sm">
        <MessagePrimitive.Attachments>{() => <File />}</MessagePrimitive.Attachments>
        <MessagePrimitive.Parts components={{ Image }} />
      </div>
    </MessagePrimitive.Root>
  );
}

function Usage() {
  const metadata = useAuiState((state) => state.message.metadata?.custom) as
    | { usage?: { totalTokens?: number }; durationMs?: number }
    | undefined;
  if (!metadata?.durationMs) return null;
  return (
    <span className="text-xs text-muted-foreground">
      {metadata.usage?.totalTokens ? `${metadata.usage.totalTokens} tokens · ` : ""}
      {(metadata.durationMs / 1000).toFixed(1)} s
    </span>
  );
}

function AssistantMessage() {
  const { t } = useAppPreferences();
  return (
    <MessagePrimitive.Root className="py-2 text-sm">
      <MessagePrimitive.Parts components={{ Text, Image, File, tools: { Fallback: ToolCard } }} />
      <MessagePrimitive.Error>
        <ErrorPrimitive.Root role="alert" className="rounded-lg border border-destructive px-3 py-2 text-destructive">
          <ErrorPrimitive.Message />
        </ErrorPrimitive.Root>
      </MessagePrimitive.Error>
      <div className="mt-1 flex items-center gap-1">
        <Usage />
        <ActionBarPrimitive.Root hideWhenRunning className="flex">
          <ActionBarPrimitive.Copy className={iconButton} aria-label={t("play.copy")} title={t("play.copy")}>
            <Copy className="size-4" />
          </ActionBarPrimitive.Copy>
          <ActionBarPrimitive.Reload className={iconButton} aria-label={t("play.regenerate")} title={t("play.regenerate")}>
            <RefreshCw className="size-4" />
          </ActionBarPrimitive.Reload>
        </ActionBarPrimitive.Root>
      </div>
    </MessagePrimitive.Root>
  );
}

function Composer({ disabled, toolbar }: { disabled: boolean; toolbar: ReactNode }) {
  const { t } = useAppPreferences();

  return (
    <ComposerPrimitive.Root className="mx-auto w-full max-w-3xl">
      <ComposerPrimitive.AttachmentDropzone className="rounded-[20px] border border-border bg-card p-3 shadow-sm focus-within:ring-2 focus-within:ring-ring data-[dragging=true]:border-primary">
        <div className="flex flex-wrap gap-2 empty:hidden">
          <ComposerPrimitive.Attachments>
            {() => (
              <AttachmentPrimitive.Root className="mb-2 flex items-center gap-1 rounded-lg border border-border px-2 py-1 text-xs">
                <AttachmentPrimitive.Name />
                <AttachmentPrimitive.Remove aria-label={t("play.removeAttachment")}>
                  <X className="size-3" />
                </AttachmentPrimitive.Remove>
              </AttachmentPrimitive.Root>
            )}
          </ComposerPrimitive.Attachments>
        </div>
        <ComposerPrimitive.Input
          rows={2}
          maxRows={8}
          disabled={disabled}
          placeholder={disabled ? t("play.addModel") : t("play.placeholder")}
          aria-label={t("play.placeholder")}
          className="w-full resize-none bg-transparent px-1 text-sm outline-none placeholder:text-muted-foreground"
        />
        <div className="mt-2 flex items-center gap-1">
          <ComposerPrimitive.AddAttachment className={iconButton} aria-label={t("play.attach")} title={t("play.attach")}>
            <Plus className="size-[18px]" />
          </ComposerPrimitive.AddAttachment>
          <span className="mx-1 h-5 w-px bg-border" />
          {toolbar}
          <span className="flex-1" />
          <AuiIf condition={(state) => state.composer.dictation == null}>
            <ComposerPrimitive.Dictate
              className={iconButton}
              aria-label={t("play.dictate")}
              title={t("play.dictate")}
              onClick={(event) => {
                if (localStorage.getItem(DICTATION_OK_KEY)) return;
                if (window.confirm(t("play.dictateNotice"))) localStorage.setItem(DICTATION_OK_KEY, "1");
                else event.preventDefault();
              }}
            >
              <Mic className="size-[18px]" />
            </ComposerPrimitive.Dictate>
          </AuiIf>
          <AuiIf condition={(state) => state.composer.dictation != null}>
            <ComposerPrimitive.StopDictation className={iconButton} aria-label={t("play.stop")}>
              <Square className="size-4 text-destructive" />
            </ComposerPrimitive.StopDictation>
          </AuiIf>
          <AuiIf condition={(state) => !state.thread.isRunning}>
            <ComposerPrimitive.Send
              disabled={disabled || undefined}
              aria-label={t("play.send")}
              title={t("play.send")}
              className="inline-flex size-8 items-center justify-center rounded-full bg-primary text-primary-foreground disabled:opacity-40"
            >
              <SendHorizontal className="size-[18px]" />
            </ComposerPrimitive.Send>
          </AuiIf>
          <AuiIf condition={(state) => state.thread.isRunning}>
            <ComposerPrimitive.Cancel
              aria-label={t("play.stop")}
              title={t("play.stop")}
              className="inline-flex size-8 items-center justify-center rounded-full bg-primary text-primary-foreground"
            >
              <Square className="size-3.5" />
            </ComposerPrimitive.Cancel>
          </AuiIf>
        </div>
      </ComposerPrimitive.AttachmentDropzone>
    </ComposerPrimitive.Root>
  );
}

export function Thread({ disabled, header, toolbar }: { disabled: boolean; header: ReactNode; toolbar: ReactNode }) {
  const { t } = useAppPreferences();

  return (
    <ThreadPrimitive.Root className="flex h-full min-w-0 flex-1 flex-col">
      <ThreadPrimitive.Viewport className="app-scroll flex-1 overflow-y-auto px-4">
        <div className="mx-auto w-full max-w-3xl py-4">
          <AuiIf condition={(state) => state.thread.isEmpty}>
            <h1 className="pt-[18vh] text-center text-2xl font-semibold">{t("play.hello")}</h1>
          </AuiIf>
          <ThreadPrimitive.Messages components={{ UserMessage, AssistantMessage }} />
        </div>
      </ThreadPrimitive.Viewport>
      <div className="space-y-2 px-4 pb-4">
        <div className="mx-auto flex w-full max-w-3xl items-center gap-2">{header}</div>
        <Composer disabled={disabled} toolbar={toolbar} />
        <AuiIf condition={(state) => state.thread.isEmpty}>
          <div className="mx-auto flex max-w-3xl flex-wrap justify-center gap-2">
            {(["play.listTools", "play.tryTool", "play.chart"] as const).map((key) => (
              <ThreadPrimitive.Suggestion
                key={key}
                prompt={t(key)}
                send={false}
                className="rounded-full border border-border px-3 py-1 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                {t(key)}
              </ThreadPrimitive.Suggestion>
            ))}
          </div>
        </AuiIf>
      </div>
    </ThreadPrimitive.Root>
  );
}

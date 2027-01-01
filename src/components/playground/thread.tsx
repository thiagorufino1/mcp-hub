"use client";

import {
  ActionBarPrimitive,
  AttachmentPrimitive,
  AuiIf,
  ComposerPrimitive,
  ErrorPrimitive,
  MessagePrimitive,
  ThreadPrimitive,
  useAuiEvent,
  useAuiState,
} from "@assistant-ui/react";
import type { SyntaxHighlighterProps } from "@assistant-ui/react-markdown";
import { memo, useEffect, useState, type ReactNode } from "react";

import { translateError } from "@/lib/error-messages";
import { MarkdownText } from "@/components/assistant-ui/elements/markdown-text";
import { GenerativeBlock } from "@/components/playground/generative-block";
import { useAppPreferences } from "@/components/providers/app-preferences-provider";
import { IconAction } from "@/components/ui/icon-action";
import { errorText } from "@/lib/error-text";
import { prepareReply } from "@/lib/reply-markdown";
import { summarizeRuns } from "@/lib/session-usage";
import { cn } from "@/lib/utils";
import { Check, Copy, Mic, Plus, RefreshCw, SendHorizontal, Square, X } from "@/components/ui/icons";
import { DICTATION_ERROR_EVENT } from "./dictation";
import { ToolCard } from "./tool-card";
import { messageRuns, useTokenText } from "./usage-panel";

const iconButton = "inline-flex size-8 items-center justify-center rounded-full text-muted-foreground transition hover:bg-muted hover:text-foreground disabled:opacity-40";

/** A ```ui block of a reply is drawn by Generative UI; while it is still arriving it does not parse yet. */
function UiBlock({ code }: SyntaxHighlighterProps) {
  const running = useAuiState((state) => state.part.status?.type === "running");
  return <GenerativeBlock value={code} open={running} />;
}

const languages = { ui: { SyntaxHighlighter: UiBlock, CodeHeader: () => null } };

const Text = memo(function Text() {
  return <MarkdownText preprocess={prepareReply} componentsByLanguage={languages} />;
});

function Attached() {
  return (
    <AttachmentPrimitive.Root className="mb-1 mr-1 inline-flex rounded-md border border-border bg-card px-2 py-1 text-meta">
      <AttachmentPrimitive.Name />
    </AttachmentPrimitive.Root>
  );
}

function File({ filename }: { filename?: string }) {
  return <span className="rounded-md border border-border px-2 py-1 text-meta">{filename ?? "file"}</span>;
}

function Image({ image }: { image: string }) {
  // Attached by the user in this session: a data URL, never a remote address.
  // eslint-disable-next-line @next/next/no-img-element
  return image.startsWith("data:") ? <img src={image} alt="" className="max-h-48 rounded-lg" /> : null;
}

function UserMessage() {
  return (
    <MessagePrimitive.Root className="flex flex-col items-end gap-1 py-2">
      <div className="max-w-[80%] whitespace-pre-wrap break-words rounded-2xl bg-muted px-4 py-2 text-chat">
        <MessagePrimitive.Attachments>{() => <Attached />}</MessagePrimitive.Attachments>
        <MessagePrimitive.Parts components={{ Image }} />
      </div>
    </MessagePrimitive.Root>
  );
}

/** Shown while a reply is on its way: before its first text, and after a tool while the model reads the result. */
function Thinking({ status }: { status: { type: string } }) {
  const { t } = useAppPreferences();
  if (status.type !== "running") return null;
  return (
    <div role="status" className="flex items-center gap-2 py-1 text-ui text-muted-foreground" data-thinking>
      <span className="flex gap-1" aria-hidden>
        {[0, 150, 300].map((delay) => (
          <span key={delay} className="size-1.5 animate-pulse rounded-full bg-muted-foreground motion-reduce:animate-none" style={{ animationDelay: `${delay}ms` }} />
        ))}
      </span>
      {t("play.thinking")}
    </div>
  );
}

function Usage() {
  const tokenText = useTokenText();
  const runs = messageRuns(useAuiState((state) => state.message.metadata?.custom));
  const running = useAuiState((state) => state.message.status?.type === "running");
  if (!runs || running) return null;
  const summary = summarizeRuns(runs);
  return (
    <span className="mr-1 text-meta tabular-nums text-muted-foreground" data-usage>
      {tokenText(summary, false)}
      {summary.durationMs > 0 && ` · ${(summary.durationMs / 1000).toFixed(1)} s`}
    </span>
  );
}

/** The error of a reply as a sentence, not as the JSON that carried it. */
function ErrorMessage() {
  const { locale } = useAppPreferences();
  const error = useAuiState((state) => (state.message.status?.type === "incomplete" ? state.message.status.error : undefined));
  return <ErrorPrimitive.Message>{error === undefined ? null : translateError(errorText(error), locale)}</ErrorPrimitive.Message>;
}

function AssistantMessage() {
  const { t } = useAppPreferences();
  const copied = useAuiState((state) => state.message.isCopied);
  return (
    <MessagePrimitive.Root className="py-2 text-chat">
      <MessagePrimitive.Parts components={{ Text, Image, File, Empty: Thinking, tools: { Fallback: ToolCard } }} />
      <MessagePrimitive.Error>
        <ErrorPrimitive.Root role="alert" className="rounded-lg border border-destructive px-3 py-2 text-destructive">
          <ErrorMessage />
        </ErrorPrimitive.Root>
      </MessagePrimitive.Error>
      {/* The height stays when the actions hide during a reply: a shift stops the auto scroll. */}
      <div className="mt-1 flex min-h-8 items-center gap-1">
        <Usage />
        <ActionBarPrimitive.Root hideWhenRunning className="flex">
          <ActionBarPrimitive.Copy asChild>
            <IconAction label={t(copied ? "play.copied" : "play.copy")}>
              {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
            </IconAction>
          </ActionBarPrimitive.Copy>
          <ActionBarPrimitive.Reload asChild>
            <IconAction label={t("play.regenerate")}>
              <RefreshCw className="size-4" />
            </IconAction>
          </ActionBarPrimitive.Reload>
        </ActionBarPrimitive.Root>
      </div>
    </MessagePrimitive.Root>
  );
}

function Composer({ disabled, toolbar, dictationSupported }: { disabled: boolean; toolbar: ReactNode; dictationSupported: boolean }) {
  const { t } = useAppPreferences();
  // Failures of attaching a file or of dictation, shown above the message box.
  const [problem, setProblem] = useState<string | null>(null);
  useAuiEvent("composer.attachmentAddError", (event) => setProblem(event.message));
  useEffect(() => {
    const onError = (event: Event) => {
      const code = (event as CustomEvent<string>).detail;
      setProblem(t(code === "not-allowed" || code === "service-not-allowed" ? "dictation.denied" : code === "network" ? "dictation.network" : "dictation.failed"));
    };
    window.addEventListener(DICTATION_ERROR_EVENT, onError);
    return () => window.removeEventListener(DICTATION_ERROR_EVENT, onError);
  }, [t]);

  return (
    <ComposerPrimitive.Root className="mx-auto w-full max-w-3xl">
      {problem && (
        <div role="alert" className="mb-2 flex items-start gap-2 rounded-lg border border-destructive px-3 py-2 text-ui text-destructive">
          <span className="min-w-0 flex-1 break-words">{problem}</span>
          <button type="button" aria-label={t("play.close")} onClick={() => setProblem(null)}>
            <X className="size-4" />
          </button>
        </div>
      )}
      <ComposerPrimitive.AttachmentDropzone className="rounded-[20px] border border-border bg-card p-3 shadow-sm focus-within:border-ring focus-within:ring-1 focus-within:ring-ring data-[dragging=true]:border-primary">
        <div className="flex flex-wrap gap-2 empty:hidden">
          <ComposerPrimitive.Attachments>
            {() => (
              <AttachmentPrimitive.Root className="mb-2 flex items-center gap-1 rounded-lg border border-border px-2 py-1 text-meta">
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
          className="w-full resize-none bg-transparent px-1 text-chat outline-none placeholder:text-muted-foreground focus-visible:outline-none"
        />
        <div className="mt-2 flex items-center gap-1">
          <ComposerPrimitive.AddAttachment className={iconButton} aria-label={t("play.attach")} title={t("play.attach")}>
            <Plus className="size-[18px]" />
          </ComposerPrimitive.AddAttachment>
          <span className="mx-1 h-5 w-px bg-border" />
          {toolbar}
          <span className="flex-1" />
          <AuiIf condition={(state) => state.composer.dictation == null}>
            {dictationSupported && (
              <ComposerPrimitive.Dictate className={iconButton} aria-label={t("play.dictate")} title={t("play.dictate")} onClick={() => setProblem(null)}>
                <Mic className="size-[18px]" />
              </ComposerPrimitive.Dictate>
            )}
          </AuiIf>
          <AuiIf condition={(state) => state.composer.dictation != null}>
            <span role="status" className="flex items-center gap-1.5 text-meta text-muted-foreground">
              <span className="size-2 animate-pulse rounded-full bg-destructive" />
              {t("dictation.listening")}
            </span>
            <ComposerPrimitive.StopDictation className={iconButton} aria-label={t("dictation.stop")} title={t("dictation.stop")}>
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

export function Thread({ disabled, header, toolbar, dictationSupported }: { disabled: boolean; header: ReactNode; toolbar: ReactNode; dictationSupported: boolean }) {
  const { t } = useAppPreferences();
  const empty = useAuiState((state) => state.thread.isEmpty);
  // Two growing spacers center the empty screen; shrinking them slides the composer to the bottom
  // without remounting it, so typed text and focus stay.
  const spacer = <div aria-hidden className={cn("shrink basis-0 transition-[flex-grow] duration-200", empty ? "grow" : "grow-0")} />;

  return (
    <ThreadPrimitive.Root className="flex h-full min-w-0 flex-1 flex-col">
      {spacer}
      <ThreadPrimitive.Viewport className={cn("app-scroll min-h-0 overflow-y-auto px-4 transition-[flex-grow] duration-200", empty ? "grow-0" : "grow basis-0")}>
        <div className="mx-auto w-full max-w-3xl py-4">
          <AuiIf condition={(state) => state.thread.isEmpty}>
            <h1 className="text-center text-hello font-semibold">{t("play.hello")}</h1>
          </AuiIf>
          <ThreadPrimitive.Messages components={{ UserMessage, AssistantMessage }} />
        </div>
      </ThreadPrimitive.Viewport>
      <div className="space-y-2 px-4 pb-4 pt-3">
        <div className="mx-auto flex w-full max-w-3xl items-center gap-2">{header}</div>
        <Composer disabled={disabled} toolbar={toolbar} dictationSupported={dictationSupported} />
        <AuiIf condition={(state) => state.thread.isEmpty}>
          <div className="mx-auto flex max-w-3xl flex-wrap justify-center gap-2">
            {(["play.listTools", "play.tryTool", "play.chart"] as const).map((key) => (
              <ThreadPrimitive.Suggestion
                key={key}
                prompt={t(key)}
                send={false}
                className="rounded-full border border-border bg-card px-3 py-1 text-ui text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                {t(key)}
              </ThreadPrimitive.Suggestion>
            ))}
          </div>
        </AuiIf>
      </div>
      {spacer}
    </ThreadPrimitive.Root>
  );
}

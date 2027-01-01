"use client";

import { translateError } from "@/lib/error-messages";
import { CheckCircle2, LoaderCircle, PencilLine, Plus, Trash2 } from "@/components/ui/icons";
import { useEffect, useRef, useState } from "react";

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
import { IconAction } from "@/components/ui/icon-action";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import type { McpServerConfig, McpTransport } from "@/types/mcp";

type Props = {
  initialServer?: McpServerConfig | null;
  isOpen: boolean;
  onClose: () => void;
  onSave: (server: McpServerConfig) => Promise<void>;
};

type ArgItem = { id: string; value: string };
type KVItem = { id: string; key: string; value: string };

function createDraft(server?: McpServerConfig | null) {
  return {
    authMode: server?.authMode ?? "none",
    args: (server?.args ?? []).map((v) => ({ id: crypto.randomUUID(), value: v })),
    command: server?.command ?? "",
    env: Object.entries(server?.env ?? {}).map(([k, v]) => ({ id: crypto.randomUUID(), key: k, value: v })),
    headers: Object.entries(server?.headers ?? {}).map(([k, v]) => ({ id: crypto.randomUUID(), key: k, value: v })),
    oauth: server?.oauth,
    name: server?.name ?? "",
    transport: server?.transport ?? ("streamable-http" satisfies McpTransport),
    url: server?.url ?? "",
  };
}

export function McpServerDialog({ initialServer, isOpen, onClose, onSave }: Props) {
  const { t, locale } = useAppPreferences();
  const firstFieldRef = useRef<HTMLInputElement | null>(null);
  const [draft] = useState(() => createDraft(initialServer));
  const [name, setName] = useState(draft.name);
  const [transport, setTransport] = useState<McpTransport>(draft.transport);
  const [authMode, setAuthMode] = useState(draft.authMode);
  const [command, setCommand] = useState(draft.command);
  const [args, setArgs] = useState<ArgItem[]>(draft.args);
  const [url, setUrl] = useState(draft.url);
  const [envItems, setEnvItems] = useState<KVItem[]>(draft.env);
  const [headerItems, setHeaderItems] = useState<KVItem[]>(draft.headers);
  const [clientName, setClientName] = useState(draft.oauth?.clientName ?? "MCP Playground");
  const [clientId, setClientId] = useState(draft.oauth?.clientId ?? "");
  const [scope, setScope] = useState(draft.oauth?.scope ?? "");
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const transportOptions: Array<{ value: McpTransport; label: string; hint: string }> = [
    { value: "stdio", label: "STDIO", hint: t("mcp.stdio.hint") },
    { value: "sse", label: "SSE", hint: t("mcp.sse.hint") },
    { value: "streamable-http", label: "HTTP", hint: t("mcp.http.hint") },
  ];
  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const timeoutId = window.setTimeout(() => firstFieldRef.current?.focus(), 50);
    return () => window.clearTimeout(timeoutId);
  }, [isOpen]);

  function handleClose() {
    if (isSaving) {
      return;
    }

    onClose();
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedName = name.trim();
    const trimmedCommand = command.trim();
    const trimmedUrl = url.trim();

    if (!trimmedName) {
      setError(t("mcp.errorName"));
      return;
    }

    if (transport === "stdio" && !trimmedCommand) {
      setError(t("mcp.errorCommand"));
      return;
    }

    if (transport !== "stdio" && !trimmedUrl) {
      setError(t("mcp.errorUrl"));
      return;
    }

    setIsSaving(true);
    setError(null);

    const safeArgs = args.map(a => a.value.trim()).filter(Boolean);
    const safeEnv = envItems.reduce((acc, item) => {
      const k = item.key.trim();
      if (k) acc[k] = item.value.trim();
      return acc;
    }, {} as Record<string, string>);
    const safeHeaders = headerItems.reduce((acc, item) => {
      const k = item.key.trim();
      if (k) acc[k] = item.value.trim();
      return acc;
    }, {} as Record<string, string>);
    const safeScope = scope.trim() || undefined;

    try {
      await onSave({
        authMode: transport === "stdio" ? "none" : authMode,
        args: safeArgs,
        command: transport === "stdio" ? trimmedCommand : undefined,
        connectionStatus: initialServer?.connectionStatus ?? "pending",
        enabled: initialServer?.enabled ?? true,
        env: transport === "stdio" ? safeEnv : {},
        errorMessage: initialServer?.errorMessage,
        headers: transport === "stdio" ? {} : safeHeaders,
        id: initialServer?.id ?? `mcp-${crypto.randomUUID()}`,
        lastCheckedAt: initialServer?.lastCheckedAt,
        name: trimmedName,
        oauth:
          transport === "stdio"
            ? undefined
            : authMode === "oauth"
              ? {
                  ...initialServer?.oauth,
                  clientId: clientId.trim() || initialServer?.oauth?.clientId,
                  clientName: clientName.trim() || "MCP Playground",
                  scope: safeScope,
                }
              : undefined,
        tools: initialServer?.tools ?? [],
        transport,
        url: transport === "stdio" ? undefined : trimmedUrl,
      });
      onClose();
    } catch (saveError) {
      setError(
        saveError instanceof Error ? saveError.message : t("mcp.saveFailed"),
      );
      setIsSaving(false);
    }
  }

  const isEditing = Boolean(initialServer);

  function getUrlLabel() {
    return transport === "sse" ? t("mcp.sseUrlLabel") : "URL";
  }

  return (
    <Dialog open={isOpen} onOpenChange={(open) => { if (!open) handleClose(); }}>
      <DialogContent className="max-w-xl gap-0 overflow-hidden rounded-xl border-border bg-card p-0 shadow-xl sm:rounded-xl">
        <DialogHeader className="border-b border-border bg-card px-6 py-4">
          <DialogTitle className="text-base font-semibold text-foreground">
            {isEditing ? t("mcp.editTitle") : t("mcp.addTitle")}
          </DialogTitle>
          <DialogDescription className="pt-1 text-[13px] text-muted-foreground">
            {t("mcp.description")}
          </DialogDescription>
        </DialogHeader>

        <form
          className="app-scroll flex max-h-[calc(90vh-160px)] flex-col gap-5 overflow-y-auto  px-6 py-5"
          onSubmit={(event) => void handleSubmit(event)}
        >
          <div className="space-y-1.5">
            <Label htmlFor="mcp-name" className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{t("mcp.name")}</Label>
            <Input
              id="mcp-name"
              ref={firstFieldRef}
              value={name}
              onChange={(event) => setName(event.target.value)}
              className="h-9 text-ui"
            />
          </div>

          <div className="space-y-2">
            <Label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{t("mcp.transport")}</Label>
            <div className="flex rounded-xl border border-border bg-muted p-1 gap-1">
              {transportOptions.map((option) => {
                const isSelected = transport === option.value;
                return (
                  <button
                    key={option.value}
                    className={cn(
                      "flex-1 rounded-xl px-3 py-1.5 text-center text-sm transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      isSelected
                        ? "bg-card shadow-sm"
                        : "hover:bg-card/60",
                    )}
                    onClick={() => setTransport(option.value)}
                    type="button"
                  >
                    <span className={cn("block font-semibold", isSelected ? "text-foreground" : "text-muted-foreground")}>
                      {option.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {transport === "stdio" ? (
            <>
              <div className="space-y-1.5">
                <Label htmlFor="mcp-command" className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{t("mcp.command")}</Label>
                <Input
                  id="mcp-command"
                  value={command}
                  onChange={(event) => setCommand(event.target.value)}
                  className="h-9 text-ui"
                />
              </div>

              {/* Args List */}
              <div className="space-y-2">
                <Label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{t("mcp.args")}</Label>
                <div className="space-y-2">
                  {args.map((item, index) => (
                    <div key={item.id} className="flex items-center gap-2">
                      <Input
                        value={item.value}
                        onChange={(e) => {
                          const newArgs = [...args];
                          newArgs[index].value = e.target.value;
                          setArgs(newArgs);
                        }}
                        className="h-9 text-ui"
                      />
                      <IconAction label={t("play.remove")} onClick={() => setArgs(args.filter(a => a.id !== item.id))}>
                        <Trash2 className="size-4" />
                      </IconAction>
                    </div>
                  ))}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setArgs([...args, { id: crypto.randomUUID(), value: "" }])}
                    className="w-full border-dashed"
                  >
                    <Plus className="mr-1 size-3.5" /> {t("mcp.addArg")}
                  </Button>
                </div>
              </div>

              {/* Env Variables List */}
              <div className="space-y-2 pt-2 border-t border-border">
                <Label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{t("mcp.env")}</Label>
                <div className="space-y-2">
                  {envItems.map((item, index) => (
                    <div key={item.id} className="flex flex-col sm:flex-row items-center gap-2">
                      <Input
                        value={item.key}
                        onChange={(e) => {
                          const newEnv = [...envItems];
                          newEnv[index].key = e.target.value;
                          setEnvItems(newEnv);
                        }}
                        className="h-9 font-mono text-ui sm:w-[160px]"
                      />
                      <span className="hidden sm:inline text-muted-foreground">=</span>
                      <Input
                        value={item.value}
                        onChange={(e) => {
                          const newEnv = [...envItems];
                          newEnv[index].value = e.target.value;
                          setEnvItems(newEnv);
                        }}
                        className="h-9 font-mono text-ui flex-1"
                      />
                      <IconAction label={t("play.remove")} onClick={() => setEnvItems(envItems.filter(e => e.id !== item.id))}>
                        <Trash2 className="size-4" />
                      </IconAction>
                    </div>
                  ))}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setEnvItems([...envItems, { id: crypto.randomUUID(), key: "", value: "" }])}
                    className="w-full border-dashed"
                  >
                    <Plus className="mr-1 size-3.5" /> {t("mcp.addEnv")}
                  </Button>
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="space-y-1.5">
                <Label htmlFor="mcp-url" className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{getUrlLabel()}</Label>
                <Input
                  id="mcp-url"
                  type="url"
                  value={url}
                  onChange={(event) => setUrl(event.target.value)}
                  className="h-9 text-ui"
                />
              </div>

              <div className="space-y-3 rounded-xl border border-border bg-card p-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="text-sm font-semibold text-foreground">{t("mcp.customHeaders")}</div>
                    <p className="text-[12px] text-muted-foreground">
                      {t("mcp.customHeadersHint")}
                    </p>
                  </div>
                </div>
                <div className="space-y-2">
                  {headerItems.map((item, index) => (
                    <div key={item.id} className="flex flex-col sm:flex-row items-center gap-2">
                      <Input
                        value={item.key}
                        onChange={(e) => {
                          const newHeaders = [...headerItems];
                          newHeaders[index].key = e.target.value;
                          setHeaderItems(newHeaders);
                        }}
                        className="h-9 font-mono text-ui sm:w-[200px]"
                      />
                      <span className="hidden sm:inline text-muted-foreground">=</span>
                      <Input
                        value={item.value}
                        onChange={(e) => {
                          const newHeaders = [...headerItems];
                          newHeaders[index].value = e.target.value;
                          setHeaderItems(newHeaders);
                        }}
                        className="h-9 font-mono text-ui flex-1"
                      />
                      <IconAction label={t("play.remove")} onClick={() => setHeaderItems(headerItems.filter(h => h.id !== item.id))}>
                        <Trash2 className="size-4" />
                      </IconAction>
                    </div>
                  ))}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setHeaderItems([...headerItems, { id: crypto.randomUUID(), key: "", value: "" }])}
                    className="w-full border-dashed"
                  >
                    <Plus className="mr-1 size-3.5" /> {t("mcp.addHeader")}
                  </Button>
                </div>
              </div>

              <div className="space-y-3 rounded-xl border border-border bg-card p-4">
                <div className="space-y-1">
                  <div className="text-sm font-semibold text-foreground">{t("mcp.authentication")}</div>
                  <p className="text-[12px] text-muted-foreground">
                    {t("mcp.authenticationHint")}
                  </p>
                </div>
                <div className="flex rounded-xl border border-border bg-muted p-1 gap-1">
                  {[
                    { value: "none", label: t("mcp.auth.none") },
                    { value: "oauth", label: "OAuth" },
                  ].map((option) => {
                    const selected = authMode === option.value;
                    return (
                      <button
                        key={option.value}
                        className={cn(
                          "flex-1 rounded-xl px-3 py-1.5 text-center text-sm transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                          selected
                            ? "bg-card shadow-sm"
                            : "hover:bg-card/60",
                        )}
                        onClick={() => setAuthMode(option.value as "none" | "oauth")}
                        type="button"
                      >
                        <span className={cn("block font-semibold", selected ? "text-foreground" : "text-muted-foreground")}>
                          {option.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
                {authMode === "oauth" ? (
                  <>
                    <div className="space-y-1.5">
                      <Label htmlFor="mcp-client-name" className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                        {t("mcp.appName")}
                      </Label>
                      <Input
                        id="mcp-client-name"
                        value={clientName}
                        onChange={(event) => setClientName(event.target.value)}
                        className="h-9 text-ui"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="mcp-client-id" className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                        Client ID
                      </Label>
                      <Input
                        id="mcp-client-id"
                        value={clientId}
                        onChange={(event) => setClientId(event.target.value)}
                        placeholder={t("mcp.clientIdPlaceholder")}
                        className="h-9 text-ui"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="mcp-scope" className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                        Scope
                      </Label>
                      <Input
                        id="mcp-scope"
                        value={scope}
                        onChange={(event) => setScope(event.target.value)}
                        placeholder={t("mcp.scopePlaceholder")}
                        className="h-9 text-ui"
                      />
                    </div>
                  </>
                ) : null}
              </div>
            </>
          )}

          {error ? (
            <div className="flex items-start gap-2.5 rounded-xl border border-[var(--color-error-soft)] bg-[var(--color-error-soft)] p-3 text-[13px] text-[var(--color-error)]">
              <span className="mt-1.5 flex-none size-1.5 shrink-0 rounded-full bg-[var(--color-error)]" />
              <div className="app-scroll max-h-[120px] flex-1 overflow-y-auto break-all font-mono text-[11px] leading-5">
                {translateError(error, locale)}
              </div>
            </div>
          ) : null}

          <DialogFooter className="items-center justify-end gap-3 border-t border-border pt-4 sm:flex-row">
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleClose}
                disabled={isSaving}
              >
                {t("sidebar.cancel")}
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={isSaving}
              >
                {isSaving ? (
                  <LoaderCircle className="size-4 animate-spin" />
                ) : isEditing ? (
                  <PencilLine className="size-4" />
                ) : (
                  <CheckCircle2 className="size-4" />
                )}
                {isSaving
                  ? t("mcp.validating")
                  : isEditing
                    ? t("sidebar.save")
                    : t("sidebar.add")}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

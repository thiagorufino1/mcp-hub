"use client";

import { useState, type ReactNode } from "react";

import { translateError } from "@/lib/error-messages";
import { McpExtras } from "@/components/chat/mcp-extras";
import { McpImportDialog } from "@/components/chat/mcp-import-dialog";
import { McpLogDialog } from "@/components/chat/mcp-log-dialog";
import { McpServerDialog } from "@/components/chat/mcp-server-dialog";
import { useAppPreferences } from "@/components/providers/app-preferences-provider";
import { Button, buttonVariants } from "@/components/ui/button";
import { IconAction } from "@/components/ui/icon-action";
import { ChevronRight, Diagnose, PencilLine, Plus, RefreshCw, Trash2 } from "@/components/ui/icons";
import { Switch } from "@/components/ui/switch";
import type { useMcpServers } from "@/hooks/use-mcp-servers";
import { serverStatus } from "@/lib/mcp-health";
import { groupPolicy, isReadOnlyTool, isToolEnabled, policyKey } from "@/lib/tool-policy";
import { cn } from "@/lib/utils";
import type { McpDiscoveredTool, McpServerConfig } from "@/types/mcp";

import { ConfirmAction } from "./confirm-action";
import { STATUS_DOT } from "./server-status";
import { DiagnosticDialog, type DiagnosisTarget } from "./diagnostic-dialog";
import { PolicyMenu, ToolPolicySelect, type PolicyProps } from "./tool-policy-select";

type Props = PolicyProps & {
  mcp: ReturnType<typeof useMcpServers>;
  onInsertText: (text: string) => void;
};

const TRANSPORT = { stdio: "STDIO", sse: "SSE", "streamable-http": "Streamable HTTP" } as const;

export function McpManager({ mcp, onInsertText, ...policy }: Props) {
  const { t, locale } = useAppPreferences();
  const [form, setForm] = useState<{ server: McpServerConfig | null } | null>(null);
  const [diagnosis, setDiagnosis] = useState<DiagnosisTarget | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);

  return (
    <div className="space-y-3">
      <div className="flex justify-end gap-2">
        <McpImportDialog
          existingNames={mcp.mcpServers.map((server) => server.name)}
          onImport={mcp.importConfig}
          triggerClassName={cn(buttonVariants({ variant: "outline", size: "sm" }))}
        />
        <Button size="sm" onClick={() => setForm({ server: null })}>
          <Plus />
          {t("play.addServer")}
        </Button>
      </div>

      {mcp.mcpServers.length === 0 && <p className="py-6 text-center text-ui text-muted-foreground">{t("play.noServers")}</p>}

      <ul className="space-y-2">
        {mcp.mcpServers.map((server) => {
          const testing = mcp.retestingServerIds.includes(server.id);
          // Enabling connects first, which takes a while on a first download: show it as it happens.
          const connecting = !server.enabled && mcp.togglingServerIds.includes(server.id);
          const status = connecting ? "testing" : serverStatus(server, testing);
          const open = expanded === server.id;
          const enabledTools = server.tools.filter((tool) => isToolEnabled(policy.policies[policyKey(server.id, tool.name)])).length;
          return (
            <li key={server.id} data-server={server.name} className="rounded-xl border border-border">
              <div className="flex items-center gap-3 px-3 py-2">
                <button
                  type="button"
                  aria-expanded={open}
                  aria-label={`${t("mcp.expand")}: ${server.name}`}
                  onClick={() => setExpanded(open ? null : server.id)}
                  className="flex min-w-0 flex-1 items-center gap-3 rounded text-left text-meta text-muted-foreground"
                >
                  <ChevronRight className={cn("size-4 shrink-0 transition", open && "rotate-90")} />
                  <span className="min-w-0 flex-1 truncate text-ui font-medium text-foreground">{server.name}</span>
                  <span data-status={status} className="flex w-28 shrink-0 items-center gap-1.5">
                    <span className={cn("size-2 rounded-full", STATUS_DOT[status])} />
                    {t(connecting ? "mcp.status.connecting" : `mcp.status.${status}`)}
                  </span>
                  <span className="w-28 shrink-0 truncate max-sm:hidden">{TRANSPORT[server.transport]}</span>
                  <span data-tool-count className="w-24 shrink-0 tabular-nums max-md:hidden">
                    {server.tools.length > 0 ? `${enabledTools}/${server.tools.length} ${t("play.tools")}` : "-"}
                  </span>
                </button>
                <Switch
                  aria-label={`${t("play.enabled")}: ${server.name}`}
                  checked={server.enabled || connecting}
                  disabled={mcp.togglingServerIds.includes(server.id)}
                  onCheckedChange={() => void mcp.handleToggleServerEnabled(server.id)}
                />
                <div className="flex shrink-0">
                  <IconAction
                    label={server.enabled ? `${t("play.retest")}: ${server.name}` : t("mcp.enableToTest")}
                    disabled={!server.enabled || testing}
                    onClick={() => void mcp.handleRetestServer(server.id)}
                  >
                    <RefreshCw className={cn("size-4", testing && "animate-spin")} />
                  </IconAction>
                  <IconAction
                    label={server.enabled ? `${t("diag.action")}: ${server.name}` : t("mcp.enableToTest")}
                    disabled={!server.enabled}
                    onClick={() => setDiagnosis({ name: server.name, body: { kind: "server", id: server.id } })}
                  >
                    <Diagnose className="size-4" />
                  </IconAction>
                  <IconAction label={`${t("play.edit")}: ${server.name}`} onClick={() => setForm({ server })}>
                    <PencilLine className="size-4" />
                  </IconAction>
                  <ConfirmAction
                    subject={`${t("play.remove")}: ${server.name}`}
                    onConfirm={() => void mcp.handleRemoveServer(server.id)}
                    trigger={
                      <IconAction label={`${t("play.remove")}: ${server.name}`}>
                        <Trash2 className="size-4" />
                      </IconAction>
                    }
                  />
                </div>
              </div>

              {server.enabled && server.needsAuth ? (
                <div role="alert" className="flex flex-wrap items-center gap-2 border-t border-border px-3 py-2 text-meta">
                  <span className="min-w-0 flex-1 text-destructive">{t("mcp.needsAuth")}</span>
                  <Button size="sm" disabled={testing} onClick={() => void mcp.reauthorize(server.id)}>
                    {t("mcp.signInAgain")}
                  </Button>
                </div>
              ) : (
                server.enabled && status === "error" && server.errorMessage && (
                  <p role="alert" className="app-scroll max-h-32 overflow-y-auto whitespace-pre-wrap break-words border-t border-border px-3 py-2 text-meta text-destructive">{translateError(server.errorMessage, locale)}</p>
                )
              )}

              {open && (
                <div className="space-y-3 border-t border-border p-3">
                  <Section title={`${t("mcp.tools")} (${server.tools.length})`} open>
                    {server.tools.length === 0 ? (
                      <p className="text-ui text-muted-foreground">{t(server.enabled ? "play.noTools" : "mcp.enableToList")}</p>
                    ) : (
                      <ToolTable server={server} {...policy} />
                    )}
                  </Section>
                  {server.enabled && ((server.prompts?.length ?? 0) > 0 || (server.resources?.length ?? 0) > 0) && (
                    <Section title={`${t("extras.prompts")} · ${t("extras.resources")} (${(server.prompts?.length ?? 0) + (server.resources?.length ?? 0)})`}>
                      <McpExtras server={server} onInsertText={onInsertText} />
                    </Section>
                  )}
                  <McpLogDialog serverId={server.id} serverName={server.name} triggerClassName={cn(buttonVariants({ variant: "outline", size: "sm" }))} />
                </div>
              )}
            </li>
          );
        })}
      </ul>

      {/* Keyed, so the form is filled from the server being edited. */}
      <DiagnosticDialog target={diagnosis} onClose={() => setDiagnosis(null)} />

      <McpServerDialog
        key={form ? (form.server?.id ?? "new") : "closed"}
        initialServer={form?.server ?? null}
        isOpen={form !== null}
        onClose={() => setForm(null)}
        onSave={async (server) => {
          await mcp.handleSaveServer(server);
          setForm(null);
        }}
      />
    </div>
  );
}

function Section({ title, open, children }: { title: string; open?: boolean; children: ReactNode }) {
  return (
    <details className="group" open={open}>
      <summary className="mb-2 flex cursor-pointer list-none items-center gap-1 rounded text-meta font-semibold uppercase tracking-wide text-muted-foreground hover:text-foreground">
        <ChevronRight className="size-3.5 transition group-open:rotate-90" />
        {title}
      </summary>
      {children}
    </details>
  );
}

function ToolTable(props: PolicyProps & { server: McpServerConfig }) {
  const { server } = props;
  const groups = [
    ["mcp.group.read", server.tools.filter(isReadOnlyTool)],
    ["mcp.group.write", server.tools.filter((tool) => !isReadOnlyTool(tool))],
  ] as const;

  return (
    <div className="space-y-3">
      {groups.map(([title, tools]) => (tools.length === 0 ? null : <ToolGroup key={title} {...props} title={title} tools={tools} />))}
    </div>
  );
}

const TOOL_COLUMNS =
  "grid items-center gap-x-2 grid-cols-[minmax(0,1fr)_4.5rem_9.5rem_4rem] md:grid-cols-[minmax(0,13rem)_minmax(0,1fr)_4.5rem_9.5rem_4rem]";

function ToolGroup({ server, policies, onPolicy, onGroupPolicy, onToolEnabled, title, tools }: PolicyProps & { server: McpServerConfig; title: "mcp.group.read" | "mcp.group.write"; tools: McpDiscoveredTool[] }) {
  const { t } = useAppPreferences();
  const [open, setOpen] = useState(true);
  const [detail, setDetail] = useState<string | null>(null);

  return (
    <section data-group={title}>
      <div className="mb-1 flex items-center justify-between gap-2">
        <button type="button" aria-expanded={open} className="flex items-center gap-1 rounded text-ui font-semibold" onClick={() => setOpen(!open)}>
          {t(title)} ({tools.length})
          <ChevronRight className={cn("size-3.5 transition", open && "rotate-90")} />
        </button>
        <PolicyMenu label={t(title)} value={groupPolicy(server.id, tools, policies)} onChange={(policy) => onGroupPolicy(server, tools, policy)} />
      </div>
      {open && (
        <div className="rounded-xl bg-muted/50 px-3">
          {/* One grid per row with fixed side columns, so the titles stay over their values. */}
          <div className={cn(TOOL_COLUMNS, "border-b border-border py-2 text-meta font-medium text-muted-foreground")} data-tool-header>
            <span>{t("mcp.col.tool")}</span>
            <span className="max-md:hidden">{t("mcp.col.description")}</span>
            <span className="text-center">{t("mcp.col.enabled")}</span>
            <span className="text-center">{t("mcp.col.policy")}</span>
            <span className="text-center">{t("mcp.col.details")}</span>
          </div>
          <ul className="divide-y divide-border">
          {tools.map((tool) => {
            const enabled = isToolEnabled(policies[policyKey(server.id, tool.name)]);
            const shown = detail === tool.name;
            return (
              <li key={tool.name} data-tool={tool.name}>
                <div className={cn(TOOL_COLUMNS, "py-2")}>
                  <span className={cn("truncate text-ui", !enabled && "text-muted-foreground")} title={tool.name}>{tool.name}</span>
                  <span className="truncate text-ui text-muted-foreground max-md:hidden" title={tool.description}>{tool.description || "-"}</span>
                  <Switch className="justify-self-center" aria-label={`${t("mcp.col.enabled")}: ${tool.name}`} checked={enabled} onCheckedChange={(next) => onToolEnabled(server, tool, next)} />
                  <span className="justify-self-center">
                    <ToolPolicySelect server={server} tool={tool} policies={policies} onPolicy={onPolicy} />
                  </span>
                  <IconAction className="justify-self-center" label={`${t("mcp.col.details")}: ${tool.name}`} aria-expanded={shown} onClick={() => setDetail(shown ? null : tool.name)}>
                    <ChevronRight className={cn("size-4 transition", shown && "rotate-90")} />
                  </IconAction>
                </div>
                {shown && (
                  <div className="space-y-2 pb-3">
                    <ToolDetails tool={tool} />
                  </div>
                )}
              </li>
            );
          })}
          </ul>
        </div>
      )}
    </section>
  );
}

function ToolDetails({ tool }: { tool: McpDiscoveredTool }) {
  const { t } = useAppPreferences();
  const schemas = [
    [t("mcp.inputSchema"), tool.inputSchema],
    [t("mcp.outputSchema"), (tool as { outputSchema?: unknown }).outputSchema],
  ] as const;

  return (
    <>
      <p className="whitespace-pre-wrap break-words text-ui">{tool.description || t("mcp.noDescription")}</p>
      {schemas.map(([title, schema]) =>
        schema == null ? null : (
          <div key={title}>
            <p className="text-meta text-muted-foreground">{title}</p>
            <pre className="app-scroll max-h-56 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-muted p-2 font-mono text-code">{JSON.stringify(schema, null, 2)}</pre>
          </div>
        ),
      )}
    </>
  );
}

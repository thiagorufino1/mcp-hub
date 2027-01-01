"use client";

import { useState } from "react";

import { translateError } from "@/lib/error-messages";
import { useAppPreferences } from "@/components/providers/app-preferences-provider";
import { ToolPolicySelect, type PolicyProps } from "@/components/playground/tool-policy-select";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { JsonEditor } from "@/components/ui/json-editor";
import { coerceArgs } from "@/lib/schema-form";
import { isToolEnabled, policyKey, toolFingerprint } from "@/lib/tool-policy";
import type { McpServerConfig } from "@/types/mcp";

import type { Send } from "./inspector-page";
import { ItemList } from "./item-list";
import { ContentBlock, JsonBlock, pretty, ResultView } from "./result-view";
import { SchemaForm } from "./schema-form";

type Tool = { name: string; description?: string; inputSchema?: unknown; outputSchema?: unknown };
type Called = {
  result?: { content?: object[]; structuredContent?: unknown; isError?: boolean };
  durationMs?: number;
  approvalId?: string;
};
type Props = { server: McpServerConfig; tools: Tool[]; send: Send; onSaved: () => unknown } & Pick<PolicyProps, "policies" | "onPolicy">;

export function ToolsView({ server, tools, send, onSaved, policies, onPolicy }: Props) {
  const { t } = useAppPreferences();
  const off = (name: string) => !isToolEnabled(policies[policyKey(server.id, name)]);

  return (
    <ItemList items={tools.map((tool) => ({ key: tool.name, name: tool.name, hint: tool.description, badge: off(tool.name) ? t("inspector.off") : undefined }))}>
      {(name) => {
        const tool = tools.find((item) => item.name === name)!;
        const saved = server.tools.find((item) => item.name === name);
        // A rule is only offered for the definition that is shown here.
        const known = saved && toolFingerprint(saved) === toolFingerprint(tool) ? saved : undefined;
        return (
          <>
            <div className="flex items-start gap-2">
              <div className="min-w-0 flex-1">
                <h2 className="break-all font-mono text-panel font-semibold">{tool.name}</h2>
                <p className="whitespace-pre-wrap break-words text-ui text-muted-foreground">{tool.description || t("mcp.noDescription")}</p>
              </div>
              {known && !off(name) && <ToolPolicySelect server={server} tool={known} policies={policies} onPolicy={onPolicy} />}
            </div>
            <details className="rounded-lg border border-border p-2">
              <summary className="cursor-pointer text-ui">Schema</summary>
              <div className="mt-2 space-y-2">
                <JsonBlock title={t("mcp.inputSchema")} value={tool.inputSchema} />
                {tool.outputSchema != null && <JsonBlock title={t("mcp.outputSchema")} value={tool.outputSchema} />}
              </div>
            </details>
            {off(name) ? <p className="text-ui text-muted-foreground">{t("inspector.toolOff")}</p> : <ToolRunner tool={tool} send={send} onSaved={known ? onSaved : undefined} />}
          </>
        );
      }}
    </ItemList>
  );
}

const parseObject = (text: string): Record<string, unknown> | null => {
  try {
    const value = JSON.parse(text) as unknown;
    return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
};

function ToolRunner({ tool, send, onSaved }: { tool: Tool; send: Send; onSaved?: () => unknown }) {
  const { t, locale } = useAppPreferences();
  // The JSON text is the one copy of the arguments; the form reads and writes it.
  const [text, setText] = useState("{}");
  const [asJson, setAsJson] = useState(false);
  const [outcome, setOutcome] = useState<(Called & { error?: string; args: Record<string, unknown> }) | null>(null);
  const [running, setRunning] = useState(false);
  const args = parseObject(text);

  async function run(body: Record<string, unknown>, sent: Record<string, unknown>) {
    setRunning(true);
    const { data, error } = await send<Called>(body);
    setOutcome({ ...data, error, args: sent });
    setRunning(false);
    return !error;
  }

  function execute() {
    if (!args) return;
    const sent = coerceArgs(tool.inputSchema, args);
    void run({ action: "call", tool: tool.name, args: sent }, sent);
  }

  const approve = (always = false) => run({ action: "approve", approvalId: outcome?.approvalId, always }, outcome!.args);
  const result = outcome?.result;

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <h3 className="text-ui font-medium">{t("inspector.arguments")}</h3>
        <span className="flex-1" />
        <Button variant="outline" size="sm" className="h-7 text-meta" aria-pressed={asJson} disabled={!args} onClick={() => setAsJson((value) => !value)}>
          JSON
        </Button>
        <CopyButton value={() => text} />
      </div>
      {asJson ? (
        <JsonEditor aria-label={t("inspector.arguments")} value={text} onChange={(event) => setText(event.target.value)} />
      ) : (
        <SchemaForm schema={tool.inputSchema} value={args ?? {}} onChange={(next) => setText(pretty(next))} />
      )}
      {!args && <p role="alert" className="text-ui text-destructive">{t("inspector.badJson")}</p>}
      <Button size="sm" disabled={!args || running} onClick={execute}>
        {t(running ? "inspector.running" : "inspector.run")}
      </Button>

      {outcome?.approvalId && (
        <section role="group" aria-label={t("inspector.approval")} className="space-y-2 rounded-lg border border-[var(--color-warning)] p-3">
          <p className="text-ui font-medium">{t("inspector.approval")}</p>
          <p className="text-meta text-muted-foreground">{t("inspector.approvalNote")}</p>
          <pre className="app-scroll max-h-40 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-muted p-2 font-mono text-code">{pretty(outcome.args)}</pre>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => void approve()}>
              {t("play.allowOnce")}
            </Button>
            {/* The server saves the permission with the approval. The screen only reads it back: writing it again would undo a choice made while the tool ran. */}
            {onSaved && (
              <Button variant="outline" size="sm" onClick={async () => { if (await approve(true)) await onSaved(); }}>
                {t("play.allow")}
              </Button>
            )}
            <Button variant="outline" size="sm" onClick={() => setOutcome(null)}>
              {t("play.deny")}
            </Button>
          </div>
        </section>
      )}

      {result && (
        <ResultView raw={result} duration={outcome.durationMs} error={result.isError}>
          {result.content?.map((part, index) => <ContentBlock key={index} part={part} />)}
          {result.structuredContent !== undefined && <JsonBlock title="structuredContent" value={result.structuredContent} />}
        </ResultView>
      )}
      {outcome?.error && (
        <ResultView raw={{ error: outcome.error }} error>
          <p className="break-words text-ui">{translateError(outcome.error, locale)}</p>
        </ResultView>
      )}
    </div>
  );
}

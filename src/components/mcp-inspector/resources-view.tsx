"use client";

import { UriTemplate } from "@modelcontextprotocol/sdk/shared/uriTemplate.js";
import { useState } from "react";

import { useAppPreferences } from "@/components/providers/app-preferences-provider";
import { Button } from "@/components/ui/button";
import type { InspectorSnapshot } from "@/lib/mcp-inspector";

import { TextArguments } from "./arguments";
import type { Send } from "./inspector-page";
import { ItemList } from "./item-list";
import { ContentBlock, ResultView } from "./result-view";

type Read = { contents: { uri: string }[] };

export function ResourcesView({ snapshot, send }: { snapshot: InspectorSnapshot; send: Send }) {
  const { t } = useAppPreferences();
  const [subscriptions, setSubscriptions] = useState(snapshot.subscriptions);
  const canSubscribe = Boolean((snapshot.capabilities as { resources?: { subscribe?: boolean } }).resources?.subscribe);
  const resources = snapshot.resources.map((item) => ({ key: item.uri, uri: item.uri, template: false, name: item.name, description: item.description, mimeType: item.mimeType }));
  const templates = snapshot.templates.map((item) => ({ key: `template:${item.uriTemplate}`, uri: item.uriTemplate, template: true, name: item.name, description: item.description, mimeType: item.mimeType }));
  const all = [...resources, ...templates];

  async function toggle(uri: string) {
    const { data } = await send<{ subscriptions: string[] }>({ action: "subscribe", uri, on: !subscriptions.includes(uri) });
    if (data) setSubscriptions(data.subscriptions);
  }

  return (
    <ItemList items={all.map((item) => ({ key: item.key, name: item.name, hint: item.uri, badge: item.template ? t("inspector.template") : undefined }))}>
      {(key) => {
        const item = all.find((entry) => entry.key === key)!;
        return (
          <>
            <div>
              <h2 className="break-all text-panel font-semibold">{item.name}</h2>
              <p className="break-all font-mono text-code">{item.uri}</p>
              <p className="text-ui text-muted-foreground">{item.description || t("mcp.noDescription")}</p>
              {item.mimeType && <p className="text-meta text-muted-foreground">{item.mimeType}</p>}
            </div>
            <ResourceReader uri={item.uri} template={item.template} send={send} />
            {canSubscribe && !item.template && (
              <div className="space-y-1">
                <Button variant="outline" size="sm" aria-pressed={subscriptions.includes(item.uri)} onClick={() => void toggle(item.uri)}>
                  {t(subscriptions.includes(item.uri) ? "inspector.unsubscribe" : "inspector.subscribe")}
                </Button>
                <p className="text-meta text-muted-foreground">{t("inspector.subscribeNote")}</p>
              </div>
            )}
          </>
        );
      }}
    </ItemList>
  );
}

function ResourceReader({ uri, template, send }: { uri: string; template: boolean; send: Send }) {
  const { t } = useAppPreferences();
  const [params, setParams] = useState<Record<string, string>>({});
  const [outcome, setOutcome] = useState<Read | null>(null);
  const variables = template ? variablesOf(uri) : [];

  async function read() {
    const body = template ? { action: "read", template: uri, params } : { action: "read", uri };
    setOutcome((await send<Read>(body)).data ?? null);
  }

  return (
    <>
      <TextArguments fields={variables.map((name) => ({ name }))} values={params} onChange={setParams} />
      <Button size="sm" onClick={() => void read()}>
        {t("inspector.read")}
      </Button>
      {outcome && (
        <ResultView raw={outcome}>
          {outcome.contents.map((content, index) => <ContentBlock key={index} part={content} />)}
        </ResultView>
      )}
    </>
  );
}

/** The server wrote the template: one that cannot be read has no fields, and reading it says why. */
function variablesOf(template: string) {
  try {
    return new UriTemplate(template).variableNames;
  } catch {
    return [];
  }
}

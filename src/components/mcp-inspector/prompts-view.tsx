"use client";

import { useState } from "react";

import { useAppPreferences } from "@/components/providers/app-preferences-provider";
import { Button } from "@/components/ui/button";
import type { InspectorSnapshot } from "@/lib/mcp-inspector";

import { TextArguments } from "./arguments";
import type { Send } from "./inspector-page";
import { ItemList } from "./item-list";
import { ContentBlock, ResultView } from "./result-view";

type Prompt = InspectorSnapshot["prompts"][number];
type Fetched = { messages: { role: string; content: object }[] };

export function PromptsView({ prompts, send }: { prompts: Prompt[]; send: Send }) {
  return (
    <ItemList items={prompts.map((prompt) => ({ key: prompt.name, name: prompt.name, hint: prompt.description }))}>
      {(name) => <PromptRunner prompt={prompts.find((item) => item.name === name)!} send={send} />}
    </ItemList>
  );
}

function PromptRunner({ prompt, send }: { prompt: Prompt; send: Send }) {
  const { t } = useAppPreferences();
  const [values, setValues] = useState<Record<string, string>>({});
  const [outcome, setOutcome] = useState<Fetched | null>(null);
  const missing = (prompt.arguments ?? []).some((item) => item.required && !values[item.name]);

  async function get() {
    const args = Object.fromEntries(Object.entries(values).filter(([, value]) => value !== ""));
    setOutcome((await send<Fetched>({ action: "prompt", name: prompt.name, args })).data ?? null);
  }

  return (
    <>
      <div>
        <h2 className="break-all font-mono text-panel font-semibold">{prompt.name}</h2>
        <p className="text-ui text-muted-foreground">{prompt.description || t("mcp.noDescription")}</p>
      </div>
      <TextArguments fields={prompt.arguments ?? []} values={values} onChange={setValues} />
      <Button size="sm" disabled={missing} onClick={() => void get()}>
        {t("inspector.getPrompt")}
      </Button>
      {outcome && (
        <ResultView raw={outcome}>
          {outcome.messages.map((message, index) => (
            <div key={index}>
              <p className="text-meta text-muted-foreground">{message.role}</p>
              <ContentBlock part={message.content} />
            </div>
          ))}
        </ResultView>
      )}
    </>
  );
}

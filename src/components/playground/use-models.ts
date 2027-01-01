"use client";

import { useCallback, useEffect, useState } from "react";

import { apiPost } from "@/lib/api-client";
import type { ModelEntry } from "@/lib/store";
import type { LLMConfig } from "@/types/llm-config";

/** Which model is chosen is all the browser remembers; the configurations live in the backend. */
const SELECTED_KEY = "mcp-hub-model";

export type ModelTest = { status: "testing" | "ok" | "error"; error?: string };

export function useModels(messages: { failed: string; network: string }) {
  const [entries, setEntries] = useState<ModelEntry[]>([]);
  const [choice, setChoice] = useState<string | null>(null);
  const [tests, setTests] = useState<Record<string, ModelTest>>({});
  const [isLoaded, setIsLoaded] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const data = await apiPost<{ models: ModelEntry[] }>("/api/models", { action: "list" });
      setEntries(data.models);
    } catch {
      // The banner for a missing token or a stopped server covers this.
    } finally {
      setIsLoaded(true);
    }
  }, []);

  useEffect(() => {
    // Browser storage is only available after mount, so this state cannot start filled.
    setChoice(localStorage.getItem(SELECTED_KEY));
    void refresh();
    // The backend may have been restarted while the tab was away.
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [refresh]);

  const selected = entries.find((entry) => entry.id === choice) ?? entries[0] ?? null;

  const select = useCallback((id: string) => {
    localStorage.setItem(SELECTED_KEY, id);
    setChoice(id);
  }, []);

  const test = useCallback(
    async (id: string) => {
      const done = (result: ModelTest) => setTests((current) => ({ ...current, [id]: result }));
      done({ status: "testing" });
      try {
        const data = await apiPost<{ ok: boolean; error?: string }>("/api/models", { action: "test", id });
        done(data.ok ? { status: "ok" } : { status: "error", error: data.error ?? messages.failed });
      } catch {
        done({ status: "error", error: messages.network });
      }
    },
    [messages.failed, messages.network],
  );

  return {
    entries,
    selected,
    selectedId: selected?.id ?? null,
    isLoaded,
    refresh,
    tests,
    /** The result of a diagnosis is the newest thing known about a model. */
    record: (id: string, result: ModelTest) => setTests((current) => ({ ...current, [id]: result })),
    test,
    select,
    save: async (input: { id?: string; name: string; config: LLMConfig }) => {
      const data = await apiPost<{ id: string; models: ModelEntry[] }>("/api/models", { action: "save", ...input });
      setEntries(data.models);
      // A new configuration was added to be used; editing keeps the current choice.
      if (!input.id) select(data.id);
      void test(data.id);
    },
    remove: async (id: string) => {
      const data = await apiPost<{ models: ModelEntry[] }>("/api/models", { action: "remove", id });
      setEntries(data.models);
    },
  };
}

export type Models = ReturnType<typeof useModels>;

export type StepUsage = { inputTokens?: number; outputTokens?: number; totalTokens?: number };

/** One MCP tool call, as the reply shows it. */
export type Call = { server: string; tool: string; durationMs?: number; error?: string };

/**
 * One request to the chat route. It may call the model several times, one per step. `rejected`
 * marks a request refused before it reached the model, which only counts as an error.
 */
export type Run = {
  at?: number;
  steps?: Record<string, StepUsage>;
  durationMs?: number;
  finished?: boolean;
  model?: string;
  firstTokenMs?: number;
  error?: string;
  rejected?: boolean;
  calls?: Record<string, Call>;
};

/**
 * Runs by id. They travel in the message metadata, which the AI SDK merges key by key, so a reply
 * that stopped for approval keeps the run before and the run after.
 */
export type Runs = Record<string, Run>;

export type UsageSummary = {
  /** Undefined when nothing reported the figure: never an estimate, never a made-up zero. */
  inputTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
  calls: number;
  durationMs: number;
  /** A reply was interrupted or a call came without usage, so the figures are a floor. */
  incomplete: boolean;
};

/** What was once seen of a run stays: the chat drops a reply's error when the next message goes out. */
export function recordRuns(current: Runs, incoming: Runs): Runs {
  const changed = Object.entries(incoming)
    .map(([id, run]) => [id, { ...current[id], ...run }] as const)
    .filter(([id, run]) => JSON.stringify(current[id]) !== JSON.stringify(run));
  return changed.length === 0 ? current : { ...current, ...Object.fromEntries(changed) };
}

export function summarizeRuns(runs: Runs): UsageSummary {
  const values = Object.values(runs).filter((run) => !run.rejected);
  const steps = values.flatMap((run) => Object.values(run.steps ?? {}));
  const sum = (key: keyof StepUsage) => {
    if (values.length === 0) return 0;
    const reported = steps.flatMap((step) => step[key] ?? []);
    return reported.length === 0 ? undefined : reported.reduce((total, value) => total + value, 0);
  };

  return {
    inputTokens: sum("inputTokens"),
    outputTokens: sum("outputTokens"),
    totalTokens: sum("totalTokens"),
    calls: steps.length,
    durationMs: values.reduce((total, run) => total + (run.durationMs ?? 0), 0),
    incomplete:
      values.some((run) => !run.finished || Object.keys(run.steps ?? {}).length === 0) ||
      steps.some((step) => step.totalTokens === undefined),
  };
}

export type UsagePoint = { at: number; inputTokens: number; outputTokens: number; totalTokens?: number };

/** One point per request that reported usage, for the chart. Nothing is filled in for the others. */
export function usageSeries(runs: Runs): UsagePoint[] {
  return Object.values(runs)
    .flatMap((run) => {
      const summary = summarizeRuns({ run });
      if (run.at === undefined || summary.inputTokens === undefined || summary.outputTokens === undefined) return [];
      return [{ at: run.at, inputTokens: summary.inputTokens, outputTokens: summary.outputTokens, totalTokens: summary.totalTokens }];
    })
    .sort((a, b) => a.at - b.at);
}

/** The requests of one model, or those that called one MCP server, with only that server's calls. */
export function filterRuns(runs: Runs, { model, server }: { model?: string; server?: string }): Runs {
  if (!model && !server) return runs;
  return Object.fromEntries(
    Object.entries(runs).flatMap(([id, run]) => {
      if (model && run.model !== model) return [];
      if (!server) return [[id, run]];
      const calls = Object.entries(run.calls ?? {}).filter(([, call]) => call.server === server);
      return calls.length ? [[id, { ...run, calls: Object.fromEntries(calls) }]] : [];
    }),
  );
}

export type Failure = { at?: number; model?: string; server?: string; tool?: string; message: string };

/** What went wrong and how quickly replies started. Errors come newest first. */
export function diagnostics(runs: Runs) {
  const values = Object.values(runs);
  const calls = values.flatMap((run) => Object.values(run.calls ?? {}));
  const measured = values.flatMap((run) => run.firstTokenMs ?? []);
  const errors: Failure[] = values
    .flatMap((run) => [
      ...(run.error ? [{ at: run.at, model: run.model, message: run.error }] : []),
      ...Object.values(run.calls ?? {}).flatMap((call) =>
        call.error ? [{ at: run.at, model: run.model, server: call.server, tool: call.tool, message: call.error }] : [],
      ),
    ])
    .sort((a, b) => (b.at ?? 0) - (a.at ?? 0));
  return {
    calls: calls.length,
    failures: calls.filter((call) => call.error).length,
    firstTokenMs: measured.length ? Math.round(measured.reduce((total, value) => total + value, 0) / measured.length) : undefined,
    errors,
  };
}

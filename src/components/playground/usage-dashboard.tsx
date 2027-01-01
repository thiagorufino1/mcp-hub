"use client";

import { useState } from "react";
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";

import { translateError } from "@/lib/error-messages";
import { useAppPreferences } from "@/components/providers/app-preferences-provider";
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ChevronDown } from "@/components/ui/icons";
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { diagnostics, filterRuns, summarizeRuns, usageSeries, type Runs, type UsageSummary } from "@/lib/session-usage";

export function UsageDashboard({ runs }: { runs: Runs }) {
  const { locale, t } = useAppPreferences();
  const [model, setModel] = useState("");
  const [server, setServer] = useState("");
  const models = [...new Set(Object.values(runs).flatMap((run) => run.model ?? []))];
  const servers = [...new Set(Object.values(runs).flatMap((run) => Object.values(run.calls ?? {}).map((call) => call.server)))];
  const shown = filterRuns(runs, { model, server });
  const session = summarizeRuns(shown);
  const report = diagnostics(shown);
  const time = (at: number) => new Date(at).toLocaleTimeString(locale);
  const series = usageSeries(shown).map((point) => ({ ...point, time: time(point.at) }));
  // Categorical slots 1 and 2 of a palette checked for color blindness on both surfaces.
  const config = {
    inputTokens: { label: t("sidebar.input"), theme: { light: "#2a78d6", dark: "#3987e5" } },
    outputTokens: { label: t("sidebar.output"), theme: { light: "#1baf7a", dark: "#199e70" } },
  } satisfies ChartConfig;

  return (
    <div className="space-y-5">
      {(models.length > 0 || servers.length > 0) && (
        <div className="flex flex-wrap items-center gap-2">
          <Filter label={t("usage.model")} value={model} options={models} onChange={setModel} />
          <Filter label={t("usage.server")} value={server} options={servers} onChange={setServer} />
          {server && <span className="text-meta text-muted-foreground">{t("usage.serverNote")}</span>}
        </div>
      )}
      <Figures title={t("play.session")} summary={session} />
      {session.incomplete && <p className="text-meta text-[var(--color-warning)]">{t("play.usageIncomplete")}</p>}

      <section className="space-y-2">
        <h3 className="text-meta font-semibold uppercase tracking-wide text-muted-foreground">{t("usage.health")}</h3>
        <dl className="grid grid-cols-3 gap-2">
          {(
            [
              [t("usage.firstToken"), report.firstTokenMs === undefined ? "-" : `${report.firstTokenMs.toLocaleString(locale)} ms`],
              [t("usage.toolCalls"), report.calls.toLocaleString(locale)],
              [t("usage.failures"), report.failures.toLocaleString(locale)],
            ] as const
          ).map(([label, value]) => (
            <div key={label} data-health className="rounded-xl border border-border px-3 py-2">
              <dt className="text-meta text-muted-foreground">{label}</dt>
              <dd className="text-hello font-semibold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
        {report.errors.length > 0 && (
          <details>
            <summary className="cursor-pointer rounded text-meta text-destructive">
              {t("usage.errors")} ({report.errors.length})
            </summary>
            <ul className="mt-2 space-y-1.5">
              {report.errors.map((entry, index) => (
                <li key={index} data-usage-error className="rounded-lg border border-border px-2 py-1.5 text-meta">
                  <p className="text-muted-foreground">
                    {[entry.at ? time(entry.at) : undefined, entry.model, entry.server, entry.tool].filter(Boolean).join(" · ")}
                  </p>
                  <p className="break-words">{translateError(entry.message, locale)}</p>
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>

      <section className="space-y-2">
        <h3 className="text-meta font-semibold uppercase tracking-wide text-muted-foreground">{t("usage.overTime")}</h3>
        {series.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border py-10 text-center text-ui text-muted-foreground">{t("usage.empty")}</p>
        ) : (
          <>
            <ChartContainer config={config} className="aspect-auto h-56 w-full">
              <LineChart data={series} margin={{ top: 8, right: 16, left: 0, bottom: 0 }} accessibilityLayer>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="time" tickLine={false} axisLine={false} minTickGap={24} padding={{ left: 12, right: 12 }} />
                <YAxis tickLine={false} axisLine={false} width={52} allowDecimals={false} tickFormatter={(value: number) => value.toLocaleString(locale)} />
                <ChartTooltip content={<ChartTooltipContent indicator="line" />} />
                <ChartLegend content={<ChartLegendContent />} />
                {(["inputTokens", "outputTokens"] as const).map((key) => (
                  <Line key={key} dataKey={key} stroke={`var(--color-${key})`} strokeWidth={2} dot={{ r: 4, fill: `var(--color-${key})` }} isAnimationActive={false} />
                ))}
              </LineChart>
            </ChartContainer>
            <details>
              <summary className="cursor-pointer rounded text-meta text-muted-foreground hover:text-foreground">{t("usage.table")}</summary>
              <div className="app-scroll mt-2 max-h-64 overflow-auto">
                <table className="w-full table-fixed text-center text-meta tabular-nums">
                  <thead className="sticky top-0 bg-popover text-muted-foreground">
                    <tr>
                      {[t("usage.time"), t("sidebar.input"), t("sidebar.output"), t("sidebar.total")].map((label) => (
                        <th key={label} scope="col" className="py-1 font-medium">{label}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {series.map((point) => (
                      <tr key={point.at} className="border-t border-border">
                        <td className="py-0.5">{point.time}</td>
                        <td className="py-0.5">{point.inputTokens.toLocaleString(locale)}</td>
                        <td className="py-0.5">{point.outputTokens.toLocaleString(locale)}</td>
                        <td className="py-0.5 font-semibold">{point.totalTokens?.toLocaleString(locale) ?? "-"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </>
        )}
      </section>

      <p className="text-meta text-muted-foreground">{t("play.usageNote")}</p>
    </div>
  );
}

function Figures({ title, summary }: { title: string; summary: UsageSummary }) {
  const { locale, t } = useAppPreferences();
  const tiles = [
    [t("play.requests"), summary.calls],
    [t("sidebar.input"), summary.inputTokens],
    [t("sidebar.output"), summary.outputTokens],
    [t("sidebar.total"), summary.totalTokens],
  ] as const;
  return (
    <section className="space-y-2">
      <h3 className="text-meta font-semibold uppercase tracking-wide text-muted-foreground">{title}</h3>
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {tiles.map(([label, value]) => (
          <div key={label} data-figure className="rounded-xl border border-border px-3 py-2">
            <dt className="text-meta text-muted-foreground">{label}</dt>
            <dd className="text-hello font-semibold">{value === undefined ? "-" : value.toLocaleString(locale)}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** One choice among what the session has seen, or everything. */
function Filter({ label, value, options, onChange }: { label: string; value: string; options: string[]; onChange: (value: string) => void }) {
  const { t } = useAppPreferences();
  if (options.length === 0) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border px-2.5 text-ui hover:bg-muted">
        <span className="text-muted-foreground">{label}:</span>
        <span className="max-w-40 truncate">{value || t("usage.all")}</span>
        <ChevronDown className="size-3" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-48">
        <DropdownMenuRadioGroup value={value} onValueChange={onChange}>
          {["", ...options].map((option) => (
            <DropdownMenuRadioItem key={option} value={option} className="text-ui">
              {option || t("usage.all")}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

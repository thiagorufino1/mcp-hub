"use client";

import { defaultGenerativeUILibrary as all, renderGenerativeUI } from "@assistant-ui/generative-ui/react";
import type { ReactNode } from "react";
import { Cell, Pie, PieChart } from "recharts";

import { useAppPreferences } from "@/components/providers/app-preferences-provider";
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { chartProperties } from "@/lib/chart-library";
import { parseUiBlock, slices } from "@/lib/chart-reply";

const MAX_SLICES = 5;

// The library's Chart draws bar, line and area. Pie and donut are added here with the same
// shadcn chart used by the usage panel, through the library's extension point.
function PieBlock({ donut, ...props }: { donut: boolean; data?: unknown; series?: unknown }) {
  const { t, locale } = useAppPreferences();
  const points = slices(props);
  // The palette has five colours: smaller slices are added up instead of repeating one.
  const shown = points.length <= MAX_SLICES ? points : [
    ...points.slice(0, MAX_SLICES - 1),
    { label: t("chart.other"), value: points.slice(MAX_SLICES - 1).reduce((sum, point) => sum + point.value, 0) },
  ];
  const data = shown.map((point, index) => ({ ...point, key: `s${index}`, fill: `var(--chart-${index + 1})` }));
  const config: ChartConfig = Object.fromEntries(
    data.map((point) => [point.key, { label: `${point.label}: ${point.value.toLocaleString(locale)}` }]),
  );

  return (
    <ChartContainer config={config} className="aspect-auto h-64 w-full" data-pie={donut ? "donut" : "pie"}>
      <PieChart accessibilityLayer>
        <ChartTooltip content={<ChartTooltipContent nameKey="key" hideLabel />} />
        <Pie data={data} dataKey="value" nameKey="key" innerRadius={donut ? "55%" : 0} isAnimationActive={false}>
          {data.map((point) => <Cell key={point.key} fill={point.fill} />)}
        </Pie>
        <ChartLegend content={<ChartLegendContent nameKey="key" />} />
      </PieChart>
    </ChartContainer>
  );
}

/** Only components that show data: no addresses to load and no inputs. */
const library = {
  Col: all.Col,
  Row: all.Row,
  Header: all.Header,
  Text: all.Text,
  Caption: all.Caption,
  Badge: all.Badge,
  Fact: all.Fact,
  Table: all.Table,
  Chart: {
    ...all.Chart,
    properties: chartProperties,
    render: (props: Record<string, unknown>): ReactNode => {
      const chart = props.variant === "pie" || props.variant === "donut"
        ? <PieBlock donut={props.variant === "donut"} data={props.data} series={props.series} />
        : (all.Chart.render as (input: unknown) => ReactNode)(props);
      return (
        <figure data-aui="root" className="space-y-2">
          {typeof props.title === "string" && <figcaption className="text-panel font-semibold">{props.title}</figcaption>}
          {chart}
        </figure>
      );
    },
  },
};

export function GenerativeBlock({ value, open }: { value: string; open?: boolean }) {
  const { t } = useAppPreferences();
  const node = parseUiBlock(value);
  if (!node) {
    return open
      ? <p role="status" className="my-2 animate-pulse text-ui text-muted-foreground motion-reduce:animate-none">{t("chart.drawing")}</p>
      : <pre><code>{value}</code></pre>;
  }
  return <div className="my-3 rounded-xl border border-border bg-card p-4" data-chart-block>{renderGenerativeUI(node, library as never)}</div>;
}

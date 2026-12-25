import { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Button } from "@lifeline/ui";
import type { Entry, Period, Stat } from "../domain/types";
import { colorVar } from "../domain/types";
import { collectionSeries, dailySeries, formatValue, readingSeries, type CollectedItem, type ReadingPoint } from "../domain/aggregate";
import { Empty } from "./charts";

// The recharts half of the Stats charts, loaded on first draw: charts.tsx wraps each one lazily.

const AXIS_TICK = { fill: "var(--chart-muted)", fontSize: 11 };
const GRID = { stroke: "var(--chart-grid)", vertical: false };

function ChartTooltip({
  active,
  payload,
  label,
  unit,
  color,
}: {
  active?: boolean;
  payload?: { value?: number | string; payload?: { label?: string } }[];
  label?: string | number;
  unit: string;
  color: string;
}) {
  const top = payload?.[0];
  if (!active || !top) return null;
  const v = top.value;
  const lbl = top.payload?.label ?? label;
  return (
    <div className="bg-popover text-popover-foreground rounded-md border px-2 py-1 text-xs shadow-md">
      <div className="text-muted-foreground">{lbl}</div>
      <div className="flex items-center gap-1.5 font-medium">
        <span className="size-2 rounded-full" style={{ background: color }} />
        {typeof v === "number" ? formatValue(v) : v}
        {unit ? <span className="text-muted-foreground font-normal">{unit}</span> : null}
      </div>
    </div>
  );
}

/** Daily bars, with a Stat's Quota as a line across them (ADR 0139), or the cumulative line, which has none. */
export function AdditiveChart({ stat, entries, period, now }: { stat: Stat; entries: Entry[]; period: Period; now?: Date }) {
  const [mode, setMode] = useState<"daily" | "cumulative">("daily");
  const data = useMemo(() => dailySeries(entries, period, now), [entries, period, now]);
  const color = colorVar(stat.color);
  if (data.length === 0 || data.every((p) => p.sum === 0)) return <Empty>No entries in this period.</Empty>;
  const interval = Math.max(0, Math.ceil(data.length / 8) - 1);
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center justify-end gap-1">
        {/* The Quota line's name, outside the plot, where no bar is drawn over it. */}
        {mode === "daily" && stat.quota > 0 && (
          <span className="text-muted-foreground mr-auto flex min-w-0 items-center gap-1.5 text-xs">
            <span aria-hidden className="border-muted-foreground w-4 shrink-0 border-t border-dashed" />
            Daily quota {formatValue(stat.quota)}
          </span>
        )}
        {(["daily", "cumulative"] as const).map((m) => (
          <Button key={m} size="sm" variant={mode === m ? "default" : "ghost"} className="capitalize" onClick={() => setMode(m)}>
            {m}
          </Button>
        ))}
      </div>
      <div className="h-60">
        <ResponsiveContainer width="100%" height="100%">
          {mode === "daily" ? (
            <BarChart data={data} barCategoryGap="25%">
              <CartesianGrid {...GRID} />
              <XAxis dataKey="label" tick={AXIS_TICK} interval={interval} axisLine={{ stroke: "var(--chart-baseline)" }} tickLine={false} />
              <YAxis tick={AXIS_TICK} axisLine={false} tickLine={false} width={36} />
              <Tooltip content={<ChartTooltip unit={stat.unit} color={color} />} cursor={{ fill: "var(--chart-grid)", opacity: 0.4 }} />
              <Bar dataKey="sum" fill={color} radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
              {/* extendDomain: the scale reaches the Quota, so its line shows even when every bar is below it. */}
              {stat.quota > 0 && (
                <ReferenceLine
                  y={stat.quota}
                  stroke="var(--muted-foreground)"
                  strokeDasharray="4 4"
                  ifOverflow="extendDomain"
                />
              )}
            </BarChart>
          ) : (
            <LineChart data={data}>
              <CartesianGrid {...GRID} />
              <XAxis dataKey="label" tick={AXIS_TICK} interval={interval} axisLine={{ stroke: "var(--chart-baseline)" }} tickLine={false} />
              <YAxis tick={AXIS_TICK} axisLine={false} tickLine={false} width={36} />
              <Tooltip content={<ChartTooltip unit={stat.unit} color={color} />} />
              <Line type="monotone" dataKey="cumulative" stroke={color} strokeWidth={2} dot={false} isAnimationActive={false} />
            </LineChart>
          )}
        </ResponsiveContainer>
      </div>
    </div>
  );
}

function TimeLine({ data, color, unit, step, height = 240 }: { data: ReadingPoint[]; color: string; unit: string; step?: boolean; height?: number }) {
  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data}>
          <CartesianGrid {...GRID} />
          <XAxis
            dataKey="ts"
            type="number"
            scale="time"
            domain={["dataMin", "dataMax"]}
            tick={AXIS_TICK}
            tickFormatter={(t: number) => new Date(t).toLocaleDateString(undefined, step ? { month: "short", year: "2-digit" } : { month: "short", day: "numeric" })}
            axisLine={{ stroke: "var(--chart-baseline)" }}
            tickLine={false}
          />
          <YAxis tick={AXIS_TICK} domain={["auto", "auto"]} axisLine={false} tickLine={false} width={36} allowDecimals={!step} />
          <Tooltip content={<ChartTooltip unit={unit} color={color} />} />
          <Line type={step ? "stepAfter" : "monotone"} dataKey="value" stroke={color} strokeWidth={2} dot={{ r: 3, fill: color, strokeWidth: 0 }} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export function MeasurementChart({ stat, entries, period }: { stat: Stat; entries: Entry[]; period: Period }) {
  const data = useMemo(() => readingSeries(entries, period), [entries, period]);
  if (data.length === 0) return <Empty>No readings in this period.</Empty>;
  return <TimeLine data={data} color={colorVar(stat.color)} unit={stat.unit} />;
}

export function CollectionChart({ stat, items }: { stat: Stat; items: CollectedItem[] }) {
  const data = useMemo(() => collectionSeries(items), [items]);
  if (items.length === 0) return <Empty>Nothing collected yet.</Empty>;
  if (items.length === 1) return <Empty>One item collected — the graph starts at two.</Empty>;
  return <TimeLine data={data} color={colorVar(stat.color)} unit="" step height={160} />;
}

export function Sparkline({ values, color }: { values: number[]; color: string }) {
  if (values.length < 2) return <div className="h-9" />;
  const data = values.map((v, i) => ({ i, v }));
  return (
    <div className="h-9">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 2, right: 2, bottom: 2, left: 2 }}>
          <Line type="monotone" dataKey="v" stroke={color} strokeWidth={1.5} dot={false} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

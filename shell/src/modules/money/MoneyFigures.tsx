import type { ComponentProps, ReactNode } from "react";
import { Amount, cn } from "@lifeline/ui";
import { formatCents, type LedgerGlance } from "@lifeline/app-ledger";

/**
 * Money's two figures of the month (spec #947, #949), worked out when read
 * from the Ledger's glance: net worth (none with no open Account yet) and
 * Budget used (what was spent, with no Targets). Look up shows them on a
 * phone, Spend beside it on the desk; `trend` adds how net worth moved.
 */
export function MoneyFigures({ ledger: { netWorth, netWorthTrend, budget }, trend = false, className, ...props }: { ledger: LedgerGlance; trend?: boolean } & ComponentProps<"dl">) {
  return (
    <dl {...props} className={cn("grid min-w-0 gap-2", className)}>
      {netWorth !== undefined && (
        <Figure label="Net worth">
          <Amount className={cn(netWorth < 0 && "text-destructive")}>{formatCents(netWorth)}</Amount>
          {trend && netWorthTrend && <NetWorthMove trend={netWorthTrend} />}
        </Figure>
      )}
      <Figure label="Budget used">
        {budget.target > 0 ? (
          <>
            <Amount className={cn(budget.spent > budget.target && "text-destructive")}>{formatCents(budget.spent)}</Amount>{" "}
            <span className="text-muted-foreground text-sm font-normal">of <Amount>{formatCents(budget.target)}</Amount></span>
          </>
        ) : (
          <>
            <Amount>{formatCents(budget.spent)}</Amount> <span className="text-muted-foreground text-sm font-normal">spent</span>
          </>
        )}
      </Figure>
    </dl>
  );
}

/** One figure: its name over its amount, which never wraps or gets cut (ADR 0065); a long one wraps between its words. */
function Figure({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid min-w-0 gap-0.5 rounded-lg border px-3 py-2">
      <dt className="text-muted-foreground text-sm">{label}</dt>
      <dd className="text-lg font-semibold tabular-nums [&>span]:whitespace-nowrap">{children}</dd>
    </div>
  );
}

/** The sparkline's drawing box, in SVG units: stretched to the figure's width, a fixed 2rem high. */
const W = 100;
const H = 32;

/**
 * How net worth moved over the trend's days: in words (up or down by how
 * much, a phrase that never breaks inside), and as a line, drawn for the eye
 * only since the words say it.
 */
function NetWorthMove({ trend }: { trend: { date: string; cents: number }[] }) {
  const first = trend[0]?.cents ?? 0;
  const last = trend.at(-1)?.cents ?? 0;
  const move = last - first;
  const low = Math.min(...trend.map((p) => p.cents));
  const high = Math.max(...trend.map((p) => p.cents));
  const y = (c: number) => (high === low ? H / 2 : H - 2 - ((c - low) / (high - low)) * (H - 4));
  const x = (i: number) => (trend.length > 1 ? (i / (trend.length - 1)) * W : W / 2);
  const points = trend.map((p, i) => `${x(i).toFixed(2)},${y(p.cents).toFixed(2)}`).join(" ");
  const days = `${trend.length} days`;
  return (
    <>
      <svg data-net-worth-trend aria-hidden viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="text-primary mt-1 block h-8 w-full">
        <polyline points={points} fill="none" stroke="currentColor" strokeWidth={2} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
      </svg>
      {/* A div, not a span: the figure keeps its spans on one line, and this wraps between its phrases. */}
      <div data-net-worth-move className="text-muted-foreground text-sm font-normal">
        {move === 0 ? (
          <>Level over {days}</>
        ) : (
          <>
            {move > 0 ? "Up" : "Down"} <Amount>{formatCents(Math.abs(move))}</Amount> in {days}
          </>
        )}
      </div>
    </>
  );
}

import { useMemo } from "react";
import { matchesTagFilter, useTagFilter } from "@lifeline/core";
import { cn } from "@lifeline/ui";
import { entriesByStat, useEntries, useStats } from "../data/repo";
import { QuickLogButton, useSummary } from "../components/StatCard";
import { QuotaMet } from "../components/QuotaMet";
import { StreakFlame } from "../components/StreakFlame";
import { useToday } from "../components/useToday";
import type { Entry, Stat } from "../domain/types";

function Row({ stat, entries, now }: { stat: Stat; entries: Entry[]; now: Date }) {
  const s = useSummary(stat, entries, now);
  const hasQuota = stat.quota > 0;
  return (
    <li className={cn("flex items-center gap-2 rounded-md px-1 py-0.5", hasQuota && "@container flex-wrap")}>
      <span className="size-2 shrink-0 rounded-full" style={{ background: s.color }} />
      <span className={cn("flex min-w-0 items-center gap-2", hasQuota && "flex-1 basis-0 @max-3xs:basis-[calc(100%-1rem)]")}>
        <span className="truncate text-sm">{stat.title}</span>
        <StreakFlame streak={s.streak} color={s.color} small />
      </span>
      {/* A reading against a Quota is long: in a narrow Card the name takes the first line (all but the dot's 1rem), this the next. */}
      <span className={cn("ml-auto flex max-w-1/2 shrink-0 items-baseline text-sm font-medium tabular-nums", hasQuota && "justify-end @max-3xs:min-w-0 @max-3xs:max-w-none @max-3xs:flex-1", s.met && "text-success")}>
        {/* The amount keeps its width, so a long unit is what shortens; it wraps at its "/". */}
        <span className="max-w-full shrink-0 text-right">
          {s.met && <QuotaMet compact className="mr-1 align-text-bottom" />}
          {s.big}
        </span>
        {s.unit && <span className="text-muted-foreground ml-1 min-w-0 truncate text-xs font-normal">{s.unit}</span>}
      </span>
      <QuickLogButton stat={stat} entries={entries} className="size-6" />
    </li>
  );
}

/** Card: every stat's headline with one-tap logging. */
export function StatsOverviewCard() {
  const filter = useTagFilter();
  const stats = useStats().filter((s) => matchesTagFilter(s.tags, filter));
  const entries = useEntries();
  const now = useToday();
  const byStat = useMemo(() => entriesByStat(entries), [entries]);
  if (stats.length === 0) {
    return <div className="text-muted-foreground flex h-full items-center justify-center text-sm">No stats yet.</div>;
  }
  return (
    <ul className="grid content-start gap-1 overflow-y-auto">
      {stats.map((s) => (
        <Row key={s.id} stat={s} entries={byStat.get(s.id) ?? []} now={now} />
      ))}
    </ul>
  );
}

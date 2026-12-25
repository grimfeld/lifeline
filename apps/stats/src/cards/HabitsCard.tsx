import { useMemo } from "react";
import { matchesTagFilter, useTagFilter } from "@lifeline/core";
import { cn } from "@lifeline/ui";
import { entriesByStat, useEntries, useStats } from "../data/repo";
import { QuickLogButton, useSummary } from "../components/StatCard";
import { DotStrip } from "../components/charts";
import { MetStrip } from "../components/MetStrip";
import { QuotaMet } from "../components/QuotaMet";
import { useToday } from "../components/useToday";
import type { Entry, Stat } from "../domain/types";
import { markedDays } from "../domain/aggregate";

function Row({ stat, entries, now }: { stat: Stat; entries: Entry[]; now: Date }) {
  const s = useSummary(stat, entries, now);
  return (
    <li className="grid grid-cols-[minmax(0,1fr)] gap-1">
      <div className="flex min-w-0 items-center gap-2">
        <span className="truncate text-sm">{stat.title}</span>
        {s.streak > 0 && <span className="text-muted-foreground shrink-0 text-xs">{s.streak}d</span>}
        <QuickLogButton stat={stat} entries={entries} className="ml-auto size-6" />
      </div>
      {stat.quota > 0 ? (
        <>
          {/* Its own line: a long amount and unit wrap here instead of crowding the name and button. */}
          <p className="text-muted-foreground text-xs wrap-anywhere">
            {s.met && <QuotaMet compact className="mr-1 align-text-bottom" />}
            <span className={cn("font-medium tabular-nums", s.met ? "text-success" : "text-foreground")}>{s.big}</span>
            {s.unit && ` ${s.unit}`} {s.caption}
          </p>
          <MetStrip stat={stat} entries={entries} now={now} />
        </>
      ) : (
        <DotStrip days={markedDays(entries)} color={s.color} now={now} />
      )}
    </li>
  );
}

/** Card: boolean stats and Daily quotas with their trailing two weeks and streak, logged inline. ("Habit" is Life Level's term.) */
export function HabitsCard() {
  const filter = useTagFilter();
  const stats = useStats().filter((s) => (s.kind === "boolean" || s.quota > 0) && matchesTagFilter(s.tags, filter));
  const entries = useEntries();
  const now = useToday();
  const byStat = useMemo(() => entriesByStat(entries), [entries]);
  if (stats.length === 0) {
    return <div className="text-muted-foreground flex h-full items-center justify-center text-center text-sm">No boolean stats or daily quotas yet.</div>;
  }
  return (
    <ul className="grid grid-cols-[minmax(0,1fr)] content-start gap-2 overflow-y-auto">
      {stats.map((s) => (
        <Row key={s.id} stat={s} entries={byStat.get(s.id) ?? []} now={now} />
      ))}
    </ul>
  );
}

import { useMemo } from "react";
import { cn } from "@lifeline/ui";
import { addDays, parts, type DateStr } from "@lifeline/core";
import { currentStreak, sameDayInYear, wordsBetween } from "../domain/journalStats";
import type { Note } from "../domain/types";

/**
 * What shows beside Days and Month (ADR 0146): the writing streak and the words of the
 * last twelve months, both from the Journal's statistics. A column of its own
 * at the desk, part of the margin's Calendar tab below it (`sheet`, where its
 * heading is for a screen reader alone). `written` comes from `writtenDates`.
 */
export function DaysStats({ dailies, written, today, sheet }: { dailies: readonly Note[]; written: Set<string>; today: DateStr; sheet?: boolean }) {
  // Both walk the Journal: worked out when it changes, not as the open Day moves.
  const streak = useMemo(() => currentStreak(written, today), [written, today]);
  const words = useMemo(() => wordsBetween(dailies, addDays(sameDayInYear(today, parts(today).y - 1), 1), today), [dailies, today]);
  return (
    <section className="grid gap-2">
      <h2 className={cn(sheet ? "sr-only" : "text-muted-foreground text-sm font-medium")}>Writing</h2>
      <dl className="grid gap-2">
        <Figure label="Streak" value={`${streak.toLocaleString()} ${streak === 1 ? "day" : "days"}`} />
        <Figure label="Words, last 12 months" value={words.toLocaleString()} />
      </dl>
    </section>
  );
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-w-0 flex-col">
      <dt className="text-muted-foreground text-xs">{label}</dt>
      <dd className="text-lg font-medium tabular-nums">{value}</dd>
    </div>
  );
}

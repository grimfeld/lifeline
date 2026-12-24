import { metDays, trailingDays } from "../domain/aggregate";
import { colorVar, type Entry, type Stat } from "../domain/types";
import { DotStrip } from "./charts";

const DAYS = 14;

/**
 * The last 14 days, oldest first, those that met the Stat's Daily quota filled
 * in its colour (ADR 0139), with the count said for a screen reader. For a Stat
 * with a Quota; `now` comes from `useToday`.
 */
export function MetStrip({ stat, entries, now }: { stat: Stat; entries: Entry[]; now: Date }) {
  const days = metDays(entries, stat.quota, now);
  const met = trailingDays(DAYS, now).filter((d) => days.has(d)).length;
  return (
    <div role="img" aria-label={`Daily quota met on ${met} of the last ${DAYS} days`}>
      <DotStrip days={days} n={DAYS} color={colorVar(stat.color)} now={now} />
    </div>
  );
}

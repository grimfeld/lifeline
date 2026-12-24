import { cn } from "@lifeline/ui";
import { Check } from "lucide-react";
import { formatValue, quotaReading } from "../domain/aggregate";
import type { Entry, Stat } from "../domain/types";

/**
 * A Stat's reading against its Quota (ADR 0139): "40 / 100 push-ups today",
 * met shown by a tick and words as well as colour, then the current and best
 * Streak. Wraps, never spills: a seven-digit amount and a long unit included.
 */
export function QuotaToday({ stat, entries, now, className }: { stat: Stat; entries: Entry[]; now: Date; className?: string }) {
  const t = quotaReading(entries, stat.quota, now);
  return (
    <div className={cn("text-muted-foreground flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1 text-sm", className)}>
      <span className="min-w-0">
        <span className={cn("font-medium tabular-nums", t.met ? "text-success" : "text-foreground")}>
          {formatValue(t.amount)} / {formatValue(t.quota)}
        </span>
        {stat.unit && <span> {stat.unit}</span>} today
      </span>
      {t.met && (
        <span className="text-success inline-flex shrink-0 items-center gap-1 font-medium">
          <Check className="size-3.5" aria-hidden />
          Daily quota met
        </span>
      )}
      <span className="shrink-0">
        <span className="text-foreground font-medium tabular-nums">{t.current}</span> day streak · best {t.best}
      </span>
    </div>
  );
}

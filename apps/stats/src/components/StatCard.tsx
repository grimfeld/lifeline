import { useMemo, useState } from "react";
import { Button, Card, CardContent, cn, toast, TagChips } from "@lifeline/ui";
import { Check, Plus } from "lucide-react";
import type { Entry, Stat } from "../domain/types";
import { colorVar } from "../domain/types";
import {
  booleanHeadline,
  collectedItems,
  collectionUniverse,
  collectionSeries,
  currentStreak,
  dailySeries,
  dayKey,
  formatValue,
  headline,
  markedDays,
  quotaReading,
  readingSeries,
} from "../domain/aggregate";
import { addEntry, logAmount } from "../data/repo";
import { AddEntryDialog } from "./AddEntryDialog";
import { DotStrip, Sparkline } from "./charts";
import { MetStrip } from "./MetStrip";
import { QuotaMet } from "./QuotaMet";
import { StreakFlame } from "./StreakFlame";
import { useToday } from "./useToday";

/**
 * Headline + caption per kind, fixed period (year / latest / last 30 days /
 * all-time); with a Daily quota, today against it (`now` from `useToday`).
 */
export function useSummary(stat: Stat, entries: Entry[], now: Date) {
  return useMemo(() => {
    const color = colorVar(stat.color);
    switch (stat.kind) {
      case "additive": {
        if (stat.quota > 0) {
          const q = quotaReading(entries, stat.quota, now);
          return { big: `${formatValue(q.amount)} / ${formatValue(q.quota)}`, unit: stat.unit, caption: "today", streak: q.current, met: q.met, color, spark: null, days: null };
        }
        const v = headline("additive", entries, "year") ?? 0;
        return { big: formatValue(v), unit: stat.unit, caption: "this year", streak: 0, met: false, color, spark: dailySeries(entries, "month").map((p) => p.cumulative), days: null };
      }
      case "measurement": {
        const v = headline("measurement", entries, "all");
        return { big: v === null ? "—" : formatValue(v), unit: stat.unit, caption: "latest", streak: 0, met: false, color, spark: readingSeries(entries, "month").map((p) => p.value), days: null };
      }
      case "boolean": {
        const days = markedDays(entries);
        const h = booleanHeadline(days, "month");
        return { big: `${h.count} / ${h.denominator}`, unit: "", caption: "of last 30 days", streak: currentStreak(days), met: false, color, spark: null, days };
      }
      case "collection": {
        const items = collectedItems(entries);
        const universe = collectionUniverse(stat);
        return { big: universe ? `${items.length} / ${universe}` : String(items.length), unit: "", caption: "collected", streak: 0, met: false, color, spark: collectionSeries(items).map((p) => p.value), days: null };
      }
    }
  }, [stat, entries, now]);
}

/** One-tap quick log: mark today (boolean) or add the default increment (additive); else open the dialog. */
export function QuickLogButton({ stat, entries, className }: { stat: Stat; entries: Entry[]; className?: string }) {
  const [open, setOpen] = useState(false);
  const todayMarked = stat.kind === "boolean" && markedDays(entries).has(dayKey(new Date()));

  async function quick() {
    if (stat.kind === "boolean") {
      if (todayMarked) return;
      await addEntry({ statId: stat.id, value: 1, ts: new Date().toISOString() });
      toast.success(`${stat.title} marked today`);
      return;
    }
    if (stat.kind === "additive" && stat.defaultIncrement) {
      const quotaMessage = await logAmount(stat, stat.defaultIncrement, new Date().toISOString());
      toast.success(quotaMessage ?? `+${formatValue(stat.defaultIncrement)} ${stat.title}`);
      return;
    }
    setOpen(true);
  }

  return (
    <>
      <Button
        size="icon"
        variant="outline"
        className={cn("size-7 rounded-full", className)}
        aria-label={stat.kind === "boolean" ? `Mark ${stat.title} today` : `Log ${stat.title}`}
        aria-pressed={stat.kind === "boolean" ? todayMarked : undefined}
        disabled={todayMarked}
        onClick={(e) => {
          e.stopPropagation();
          void quick();
        }}
      >
        {todayMarked ? <Check className="size-3.5" /> : <Plus className="size-3.5" />}
      </Button>
      <AddEntryDialog open={open} onOpenChange={setOpen} stat={stat} entries={entries} />
    </>
  );
}

export function StatCard({ stat, entries, onOpen }: { stat: Stat; entries: Entry[]; onOpen: () => void }) {
  const now = useToday();
  const s = useSummary(stat, entries, now);
  return (
    <Card className="cursor-pointer py-3 transition-colors hover:bg-accent/40" onClick={onOpen}>
      <CardContent className="grid gap-2 px-4">
        <div className="flex items-center gap-2">
          <span className="size-2 rounded-full" style={{ background: s.color }} />
          {/* The tile's keyboard route; a pointer may click anywhere on the Card. */}
          <button
            type="button"
            className="focus-visible:ring-ring/50 min-w-0 cursor-pointer truncate rounded-sm text-left text-sm font-medium outline-none focus-visible:ring-3"
            onClick={(e) => {
              e.stopPropagation();
              onOpen();
            }}
          >
            {stat.title}
          </button>
          <StreakFlame streak={s.streak} color={s.color} className="ml-1" />
          <QuickLogButton stat={stat} entries={entries} className="ml-auto" />
        </div>
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-1">
          <span className={cn("min-w-0 text-2xl font-semibold tabular-nums", s.met && "text-success")}>{s.big}</span>
          {s.unit && <span className="text-muted-foreground min-w-0 text-sm wrap-anywhere">{s.unit}</span>}
          <span className="text-muted-foreground ml-1 text-xs">{s.caption}</span>
          {s.met && <QuotaMet className="ml-1 text-xs" />}
        </div>
        {(stat.tags ?? []).length > 0 && <TagChips tags={stat.tags} size="xs" />}
        {stat.quota > 0 ? (
          <MetStrip stat={stat} entries={entries} now={now} />
        ) : s.days ? (
          <DotStrip days={s.days} color={s.color} />
        ) : (
          <Sparkline values={s.spark ?? []} color={s.color} />
        )}
      </CardContent>
    </Card>
  );
}

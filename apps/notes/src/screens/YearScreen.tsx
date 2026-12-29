import { useEffect, useMemo, useRef, useState } from "react";
import { Button, ContentContainer, EmptyState, PhoneDock, ToggleGroup, ToggleGroupItem, cn, useNarrow } from "@lifeline/ui";
import { clampedDate, parts, useDayMarks, type DateStr } from "@lifeline/core";
import { PenLine } from "lucide-react";
import { moodFace, moodOf, monthWeeks } from "../domain/month";
import type { Distance } from "../domain/distance";
import { WORD_STEPS, countIn, dayWords, daysWritten, isMonthAhead, monthName, storeYearShade, wordShade, yearBars, yearName, yearShade, type YearShade } from "../domain/year";
import { sameDayInYear } from "../domain/journalStats";
import type { Note } from "../domain/types";
import { ReviewLink } from "./MonthScreen";

/** A day's square shaded by its words, from the faintest to the fullest (`wordShade`'s 1 to 4). */
const WORD_FILL = ["bg-muted", "bg-primary/25", "bg-primary/50", "bg-primary/75", "bg-primary"] as const;

/** The legend's words for each shade by words. */
const WORD_LEGEND = WORD_STEPS.map((from, i) => {
  const next = WORD_STEPS[i + 1];
  return next === undefined ? `${from}+` : `${from}–${next - 1}`;
});

type Mood = { label: string; color: string; order: number };

/** How a Mood's colour shades a square, the same in a day and in the legend. */
const moodTint = (color: string) => ({ background: `color-mix(in oklab, ${color} var(--mood-shade), transparent)` });

/**
 * The Journal at Year (ADR 0146): the open Day's year as twelve small months,
 * each day shaded by its Mood (the Daylog Contract's day marks, read once for
 * the year) or by its words, with a legend; the choice is kept on this device
 * and starts at Mood. Each month is named by how many Days it holds (or that it
 * lies ahead) and opens at Month. Over them, one bar per year jumps to it;
 * under them, the year's review. `written` comes from `writtenDates`, `go`
 * moves to a distance and a Day.
 */
export function YearScreen({
  dailies,
  reviews,
  written,
  date,
  today,
  loaded,
  go,
}: {
  dailies: readonly Note[];
  reviews: readonly Note[];
  written: ReadonlySet<string>;
  date: DateStr;
  today: DateStr;
  /** Whether the store has been read: until then nothing shows, not even the empty state. */
  loaded: boolean;
  go: (distance: Distance, date: DateStr) => void;
}) {
  const { y: year, day } = parts(date);
  const thisYear = parts(today).y;
  const marks = useDayMarks(`${year}-01-01`, `${year}-12-31`);
  const narrow = useNarrow();
  const [shade, setShade] = useState<YearShade>(() => yearShade(localStorage));
  const moods = useMemo(() => {
    const out = new Map<string, Mood>();
    for (const [d, mark] of marks) {
      const mood = moodOf(mark);
      if (mood) out.set(d, { ...mood, order: mark.order ?? 0 });
    }
    return out;
  }, [marks]);
  // Only this year's Days are looked at, however many years the Journal holds.
  const words = useMemo(() => (shade === "words" ? dayWords(dailies, written, year) : new Map<string, number>()), [dailies, written, year, shade]);
  const bars = useMemo(() => yearBars(written, thisYear, year), [written, thisYear, year]);
  // The year's Days written, and each month's, counted once.
  const months = useMemo(
    () =>
      Array.from({ length: 12 }, (_, i) => {
        const key = `${year}-${String(i + 1).padStart(2, "0")}`;
        return { key, count: countIn(written, key) };
      }),
    [written, year],
  );
  const yearCount = months.reduce((sum, m) => sum + m.count, 0);
  // On a phone the years outgrow the width: the open one is brought into view, again once the store has been read.
  const openBar = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    openBar.current?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }, [year, loaded]);
  const review = reviews.find((n) => n.title === String(year));

  if (!loaded) return <div className="min-h-0 flex-1" />;
  if (written.size === 0)
    return (
      <div className="min-h-0 flex-1 overflow-y-auto p-4 cq-md:p-6">
        <EmptyState
          className="mx-auto max-w-3xl"
          action={
            <Button size={narrow ? "touch" : "default"} onClick={() => go("page", today)}>
              <PenLine /> Write today
            </Button>
          }
        >
          No Day written yet.
        </EmptyState>
      </div>
    );

  const choose = (next: string) => {
    if (next !== "mood" && next !== "words") return;
    storeYearShade(localStorage, next);
    setShade(next);
  };
  const most = Math.max(1, ...bars.map((b) => b.count));
  return (
    <ContentContainer className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto grid w-full max-w-6xl content-start gap-4 p-3 cq-md:p-6">
          {/* Scrolls sideways when the years outgrow the width; the bar brought into view stops short of the edge (`scroll-mx-1`), which would cut its ring. */}
          <nav aria-label="Years" className="flex min-w-0 gap-1 overflow-x-auto p-1">
            {bars.map((b) => (
              <button
                key={b.year}
                type="button"
                ref={b.year === year ? openBar : undefined}
                aria-label={yearName(b.year, b.count)}
                aria-current={b.year === year ? "true" : undefined}
                onClick={() => go("year", sameDayInYear(date, b.year))}
                className={cn(
                  "hover:bg-accent focus-visible:ring-ring/(--focus-share) flex min-h-11 min-w-11 shrink-0 scroll-mx-1 flex-col items-center justify-end gap-1 rounded-md px-1 py-1 outline-none focus-visible:ring-3",
                  b.year === year && "bg-accent ring-primary ring-1",
                )}
              >
                <span aria-hidden className="bg-muted relative h-8 w-2 overflow-hidden rounded-sm">
                  <span className="bg-primary absolute inset-x-0 bottom-0" style={{ height: `${(b.count / most) * 100}%` }} />
                </span>
                <span aria-hidden className={cn("text-2xs tabular-nums", b.year === year ? "font-medium" : "text-muted-foreground")}>
                  {b.year}
                </span>
              </button>
            ))}
          </nav>
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
            <h2 className="title-part min-w-0 truncate font-medium">
              {year} · {daysWritten(yearCount)}
            </h2>
            <div className="flex min-w-0 flex-wrap items-center gap-3">
              {/* A view switch: in the Phone dock on a phone, here on the desk. */}
              <PhoneDock order={1}>
                <ToggleGroup
                  aria-label="Shade by"
                  size="touch"
                  className="cq-max-md:-my-2 cq-max-md:border-transparent cq-max-md:bg-transparent dark:cq-max-md:bg-transparent"
                  value={shade} onValueChange={choose}>
                  <ToggleGroupItem value="mood">Mood</ToggleGroupItem>
                  <ToggleGroupItem value="words">Words</ToggleGroupItem>
                </ToggleGroup>
              </PhoneDock>
              <Legend shade={shade} moods={moods} />
            </div>
          </div>
          <section aria-label={String(year)} className="grid grid-cols-2 gap-2 cq-sm:grid-cols-3 cq-lg:grid-cols-4">
            {months.map(({ key, count }) => (
              <YearMonth
                key={key}
                month={key}
                name={monthName(key, count, today)}
                count={count}
                open={key === date.slice(0, 7)}
                ahead={isMonthAhead(key, today)}
                shadeOf={(d) => (shade === "mood" ? moodShade(moods.get(d), written.has(d)) : wordFill(words.get(d) ?? 0))}
                onOpen={() => go("month", clampedDate(year, Number(key.slice(5)), day))}
              />
            ))}
          </section>
          <nav aria-label={`Review of ${year}`} className="grid gap-2 cq-lg:grid-cols-3">
            <ReviewLink period={String(year)} review={review?.body} />
          </nav>
        </div>
      </div>
    </ContentContainer>
  );
}

/** How a day's square is shaded: its `data-shade` (none when unshaded), its class and its colour. */
type DayShade = { shade?: string; className: string; color?: string };

const moodShade = (mood: Mood | undefined, written: boolean): DayShade =>
  mood ? { shade: "mood", className: "", color: mood.color } : written ? { shade: "written", className: "bg-muted-foreground/40" } : { className: "bg-muted" };

function wordFill(words: number): DayShade {
  const level = wordShade(words);
  return { shade: level ? String(level) : undefined, className: WORD_FILL[level] };
}

/** One small month: its name and count, and its days in weeks from Monday, each shaded. The whole month is one button, opening it at Month. */
function YearMonth({
  month,
  name,
  count,
  open,
  ahead,
  shadeOf,
  onOpen,
}: {
  month: string;
  name: string;
  count: number;
  open: boolean;
  ahead: boolean;
  shadeOf: (date: DateStr) => DayShade;
  onOpen: () => void;
}) {
  const weeks = monthWeeks(`${month}-01`);
  const label = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)) - 1, 1)).toLocaleDateString(undefined, { month: "long", timeZone: "UTC" });
  return (
    <button
      type="button"
      data-month={month}
      data-ahead={ahead || undefined}
      aria-label={name}
      aria-current={open ? "date" : undefined}
      onClick={onOpen}
      className={cn(
        "bg-card hover:bg-accent focus-visible:ring-ring/(--focus-share) grid min-h-11 min-w-0 content-start gap-1.5 rounded-lg border p-2 text-left outline-none focus-visible:ring-3",
        ahead && "faded-60 border-dashed",
        open && "ring-primary ring-2",
      )}
    >
      <span aria-hidden className="flex min-w-0 items-baseline justify-between gap-2">
        <span className="title-part-sm min-w-0 flex-1 truncate font-medium">{label}</span>
        <span className="text-muted-foreground shrink-0 text-xs tabular-nums">{ahead && count === 0 ? "ahead" : count}</span>
      </span>
      <span aria-hidden className="grid grid-cols-7 gap-0.5">
        {weeks.flatMap((w) =>
          w.days.map((d, i) => {
            if (!d) return <span key={`${w.key}-${i}`} />;
            const s = shadeOf(d);
            return (
              <span
                key={d}
                data-date={d}
                data-shade={s.shade}
                className={cn("aspect-square rounded-xs", s.className)}
                style={s.color ? moodTint(s.color) : undefined}
              />
            );
          }),
        )}
      </span>
    </button>
  );
}

/** What the shades mean: each Mood seen this year by its face, word and colour, in the Moods' own order, or the steps of words. */
function Legend({ shade, moods }: { shade: YearShade; moods: ReadonlyMap<string, Mood> }) {
  const items: { key: string; label: string; className?: string; color?: string }[] =
    shade === "words"
      ? [...WORD_LEGEND.map((label, i) => ({ key: label, label, className: WORD_FILL[i + 1] })), { key: "unit", label: "words" }]
      : [
          ...[...new Map([...moods.values()].map((m) => [m.label, m])).values()].sort((a, b) => a.order - b.order).map((m) => {
            const { face, word } = moodFace(m.label);
            return { key: m.label, label: `${face} ${word}`.trim(), color: m.color };
          }),
          { key: "written", label: "written, no Mood", className: "bg-muted-foreground/40" },
        ];
  return (
    <ul aria-label="Legend" className="text-muted-foreground flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-xs">
      {items.map((it) => (
        <li key={it.key} className="flex max-w-full min-w-0 items-center gap-1">
          {(it.className || it.color) && (
            <span aria-hidden className={cn("size-3 shrink-0 rounded-xs", it.className)} style={it.color ? moodTint(it.color) : undefined} />
          )}
          <span className="truncate">{it.label}</span>
        </li>
      ))}
    </ul>
  );
}

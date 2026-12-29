import { useMemo } from "react";
import { Link } from "react-router";
import { Button, ContentContainer, EmptyState, cn, useNarrow } from "@lifeline/ui";
import { formatHuman, useDayMarks, type DateStr, type LinkIndex } from "@lifeline/core";
import { MarkdownView } from "@lifeline/editor";
import { BookOpen, Camera, PenLine } from "lucide-react";
import { dayName, hasPhoto, moodFace, moodOf, monthWeeks } from "../domain/month";
import type { Distance } from "../domain/distance";
import { isWrittenDay, ownWords } from "../domain/written";
import { periodKey, periodLabel, periodRange } from "../domain/periods";
import { periodHref, type Note } from "../domain/types";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** How much of a Day's own words its square holds: more than three lines can show, so the ellipsis is the box's, not a count's. */
const OPENING = 200;

/**
 * The Journal at Month (ADR 0146): the open Day's month as weeks from Monday,
 * each with a dot leading to its review, then the month's, quarter's and year's
 * reviews (`reviews` holds the review Documents of all four stretches). Each day with its opening
 * words where the month has the room and marks alone where it hasn't: its Mood (the
 * Daylog Contract's day marks, read once for the month), photos, today, the
 * picked day (the open Day) and days ahead, each told apart by more than
 * colour. The picked Day shows beside the month, or straight under its weeks
 * when the screen is too narrow for both, to read; picking another day picks it
 * here, and picking it again, or Open page,
 * goes to Page. `written` comes from `writtenDates`, `go` moves to a distance
 * and a Day.
 */
export function MonthScreen({
  dailies,
  reviews,
  written,
  date,
  today,
  loaded,
  index,
  go,
}: {
  dailies: readonly Note[];
  reviews: readonly Note[];
  written: ReadonlySet<string>;
  date: DateStr;
  today: DateStr;
  /** Whether the store has been read: until then nothing shows, not even the empty state. */
  loaded: boolean;
  index: LinkIndex;
  go: (distance: Distance, date: DateStr) => void;
}) {
  const month = periodKey("month", date);
  const { from: first, to: last } = periodRange(month)!;
  const weeks = useMemo(() => monthWeeks(first), [first]);
  const moods = useDayMarks(first, last);
  // Only this month's Days are looked at, however many years the Journal holds.
  const byDate = useMemo(() => {
    const out = new Map<string, Note>();
    for (const n of dailies) if (n.title.startsWith(month)) out.set(n.title, n);
    return out;
  }, [dailies, month]);
  const byPeriod = useMemo(() => new Map(reviews.map((n) => [n.title, n])), [reviews]);

  if (!loaded) return <div className="min-h-0 flex-1" />;
  if (written.size === 0)
    return (
      <div className="min-h-0 flex-1 overflow-y-auto p-4 cq-md:p-6">
        <EmptyState
          className="mx-auto max-w-3xl"
          action={
            <Button onClick={() => go("page", today)}>
              <PenLine /> Write today
            </Button>
          }
        >
          No Day written yet.
        </EmptyState>
      </div>
    );

  const pick = (day: DateStr) => go(day === date ? "page" : "month", day);
  const note = byDate.get(date);
  // The screen is its own content container, so its cq- classes measure the room Month has (the
  // Window less the Writing column and the margin), not the Window: side by side from 48rem, where
  // the month's day squares are still 44 px wide beside a 20rem Day. Stacked, the picked Day comes
  // straight after the weeks, before the reviews.
  return (
    <ContentContainer className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto grid w-full max-w-6xl content-start gap-4 px-0.5 py-3 cq-md:grid-cols-[minmax(0,1fr)_20rem] cq-md:grid-rows-[auto_1fr] cq-md:items-start cq-md:p-6">
          <section aria-label={periodLabel(month)} className="grid min-w-0 gap-1">
            <h2 className="title-part font-medium cq-max-md:px-2.5">{periodLabel(month)}</h2>
            <div aria-hidden className={cn(WEEK_ROW, "text-muted-foreground text-2xs text-center")}>
              <span />
              {WEEKDAYS.map((d) => (
                <span key={d}>{d}</span>
              ))}
            </div>
            {weeks.map((week) => (
              <div key={week.key} role="group" aria-label={periodLabel(week.key)} data-week={week.key} className={WEEK_ROW}>
                <WeekDot week={week.key} written={isWrittenDay(byPeriod.get(week.key))} />
                {week.days.map((d, i) =>
                  d ? (
                    <MonthDay
                      key={d}
                      date={d}
                      written={written.has(d)}
                      body={byDate.get(d)?.body}
                      mood={moodOf(moods.get(d))}
                      today={d === today}
                      picked={d === date}
                      ahead={d > today}
                      pick={pick}
                    />
                  ) : (
                    <span key={i} />
                  ),
                )}
              </div>
            ))}
          </section>
          <PickedDay date={date} note={written.has(date) ? note : undefined} index={index} go={go} />
          <nav aria-label={`Reviews of ${periodLabel(month)}`} className="grid gap-2 cq-max-md:px-2.5 cq-lg:grid-cols-3">
            {(["month", "quarter", "year"] as const).map((kind) => {
              const key = periodKey(kind, date);
              return <ReviewLink key={key} period={key} review={byPeriod.get(key)?.body} />;
            })}
          </nav>
        </div>
      </div>
    </ContentContainer>
  );
}

/** The picked Day (`note` when written), to read: beside the month on its second column, or under the weeks when stacked. */
function PickedDay({ date, note, index, go }: { date: DateStr; note: Note | undefined; index: LinkIndex; go: (distance: Distance, date: DateStr) => void }) {
  const narrow = useNarrow();
  return (
    <section aria-label="Picked Day" className="bg-card grid min-w-0 gap-2 rounded-lg border p-3 cq-max-md:mx-2.5 cq-md:col-start-2 cq-md:row-span-2 cq-md:row-start-1 cq-md:p-4">
      <h2 className="title-part-day font-medium">{formatHuman(date)}</h2>
      {note ? <MarkdownView body={note.body} index={index} docDate={date} hideOwnDaylog compact origin={note.id} /> : <p className="text-muted-foreground text-sm">Nothing written.</p>}
      <Button variant="outline" size={narrow ? "touch" : "sm"} className="w-fit" onClick={() => go("page", date)}>
        <BookOpen /> Open page
      </Button>
    </section>
  );
}

/**
 * A week's row, and the weekdays over it: the review's dot, then the seven days.
 * The dot's column is 44 px (2.75rem) to touch when narrow and 1.75rem at the desk;
 * the days share the rest, `minmax(0, …)` so long words wrap rather than widen a day.
 */
const WEEK_ROW = "grid grid-cols-[2.75rem_repeat(7,minmax(0,1fr))] cq-md:grid-cols-[1.75rem_repeat(7,minmax(0,1fr))] cq-md:gap-1";

/** A week's dot, leading to its review: filled when written, a hollow ring when not. */
function WeekDot({ week, written }: { week: string; written: boolean }) {
  return (
    <Link
      to={periodHref(week)}
      aria-label={`${periodLabel(week)} review, ${written ? "written" : "not written"}`}
      className="hover:bg-accent focus-visible:ring-ring/(--focus-share) grid min-h-11 place-items-center rounded-md outline-none focus-visible:ring-3"
    >
      {written ? <span data-written className="bg-primary size-2.5 rounded-full" /> : <span className="border-muted-foreground size-2.5 rounded-full border" />}
    </Link>
  );
}

/** A month's, quarter's or year's review (`review` its body): its opening words cut to two lines, or Write the review. It leads to the review. */
export function ReviewLink({ period, review }: { period: string; review: string | undefined }) {
  const words = ownWords(review ?? "").slice(0, OPENING);
  return (
    <Link to={periodHref(period)} className="hover:bg-accent focus-visible:ring-ring/(--focus-share) grid min-h-11 min-w-0 content-start gap-1 rounded-lg border p-2 outline-none focus-visible:ring-3">
      <span className="text-muted-foreground text-sm font-medium">{periodLabel(period)}</span>
      {words ? <span className="font-reading line-clamp-2 text-sm">{words}</span> : <span className="text-primary text-sm">Write the review</span>}
    </Link>
  );
}

/**
 * One day's square: its number, and its marks: today's number in a filled
 * disc, the picked day ringed, a written day boxed, a day ahead dashed and
 * faded, its Mood's face on its colour, a camera for photos. Its opening words
 * show once the month has the room (stacked from 40rem, beside the Day from
 * 64rem), cut to the lines there is room for.
 */
function MonthDay({
  date,
  written,
  body,
  mood,
  today,
  picked,
  ahead,
  pick,
}: {
  date: DateStr;
  written: boolean;
  body: string | undefined;
  mood: { label: string; color: string } | undefined;
  today: boolean;
  picked: boolean;
  ahead: boolean;
  pick: (date: DateStr) => void;
}) {
  const photo = written && hasPhoto(body);
  const words = written ? ownWords(body ?? "").slice(0, OPENING) : "";
  return (
    <button
      type="button"
      data-date={date}
      data-ahead={ahead || undefined}
      aria-label={dayName(date, { written, mood: mood?.label, photo })}
      aria-pressed={picked}
      aria-current={today ? "date" : undefined}
      onClick={() => pick(date)}
      className={cn(
        "hover:bg-accent focus-visible:ring-ring/(--focus-share) relative flex min-h-11 min-w-0 flex-col gap-0.5 overflow-hidden rounded-md border p-1 text-left outline-none focus-visible:z-2 focus-visible:ring-3 cq-sm:cq-max-md:h-24 cq-md:p-1.5 cq-lg:h-24",
        written ? "bg-card border-border" : "border-transparent",
        ahead && "border-border border-dashed",
        // Over the next day: with no gap between them its box would hide this ring's right side.
        picked && "ring-primary z-1 ring-2",
      )}
    >
      <span className="flex w-full min-w-0 flex-wrap items-center gap-0.5">
        <span className={cn("text-2xs grid size-5 shrink-0 place-items-center rounded-full tabular-nums cq-md:text-xs", today ? "bg-primary text-primary-foreground font-medium" : written ? "font-medium" : "text-muted-foreground", ahead && "faded-60")}>
          {Number(date.slice(-2))}
        </span>
        {mood && (
          <span data-mood aria-hidden className="text-2xs grid size-5 shrink-0 place-items-center rounded-full" style={{ background: `color-mix(in oklab, ${mood.color} var(--mood-tint), transparent)` }}>
            {moodFace(mood.label).face}
          </span>
        )}
        {photo && <Camera data-photo aria-hidden className="text-muted-foreground size-3 shrink-0" />}
      </span>
      {words && <span className="text-muted-foreground font-reading hidden text-xs cq-sm:cq-max-md:line-clamp-2 cq-lg:line-clamp-2 cq-xl:line-clamp-3">{words}</span>}
    </button>
  );
}


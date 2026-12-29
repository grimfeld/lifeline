import { memo, useMemo } from "react";
import { Button, EmptyState, cn, useNarrow } from "@lifeline/ui";
import { daysInMonth, formatHuman, useDayMarks, type DateStr, type LinkIndex, type SurfaceDayMark } from "@lifeline/core";
import { MarkdownView } from "@lifeline/editor";
import { BookOpen, Camera, PenLine } from "lucide-react";
import { dayName, hasPhoto, monthWeeks } from "../domain/month";
import type { Distance } from "../domain/distance";
import { ownWords } from "../domain/written";
import { periodKey, periodLabel } from "../domain/periods";
import type { Note } from "../domain/types";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** How much of a Day's own words its square holds: more than three lines can show, so the ellipsis is the box's, not a count's. */
const OPENING = 200;

/** The face a Mood's label opens with ("🙂" of "🙂 Good"), shown on its day beside its colour. */
const faceOf = (label: string) => label.match(/^[^\p{L}\p{N}]+/u)?.[0]?.trim() ?? "";

/**
 * The Journal at Month (ADR 0146): the open Day's month as weeks from Monday
 * (each a group with `data-week`, its review's key), each day with its opening
 * words where there is room and marks alone where there isn't: its Mood (the
 * Daylog Contract's day marks, read once for the month), photos, today, the
 * picked day (the open Day) and days ahead, each told apart by more than
 * colour. The picked Day shows beside the month (below it unless the page is wide), to
 * read; picking another day picks it here, and picking it again, or Open page,
 * goes to Page. `written` comes from `writtenDates`, `go` moves to a distance
 * and a Day.
 */
export function MonthScreen({
  dailies,
  written,
  date,
  today,
  loaded,
  index,
  go,
}: {
  dailies: readonly Note[];
  written: ReadonlySet<string>;
  date: DateStr;
  today: DateStr;
  /** Whether the store has been read: until then nothing shows, not even the empty state. */
  loaded: boolean;
  index: LinkIndex;
  go: (distance: Distance, date: DateStr) => void;
}) {
  const month = periodKey("month", date);
  const weeks = useMemo(() => monthWeeks(date), [month]); // eslint-disable-line react-hooks/exhaustive-deps -- the weeks are the month's, whichever of its days is open
  const first = `${month}-01`;
  const last = `${month}-${String(daysInMonth(Number(month.slice(0, 4)), Number(month.slice(5)))).padStart(2, "0")}`;
  const moods = useDayMarks(first, last);
  // Only this month's Days are looked at, however many years the Journal holds.
  const byDate = useMemo(() => {
    const out = new Map<string, Note>();
    for (const n of dailies) if (n.title.startsWith(month)) out.set(n.title, n);
    return out;
  }, [dailies, month]);
  const narrow = useNarrow();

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
  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto grid w-full max-w-6xl content-start gap-4 p-3 cq-md:p-6 cq-xl:grid-cols-[minmax(0,1fr)_20rem] cq-xl:items-start">
        <section aria-label={periodLabel(month)} className="grid min-w-0 gap-1">
          <h2 className="text-muted-foreground text-sm font-medium">{periodLabel(month)}</h2>
          <div aria-hidden className="text-muted-foreground text-2xs grid grid-cols-7 gap-0.5 text-center cq-md:gap-1">
            {WEEKDAYS.map((d) => (
              <span key={d}>{d}</span>
            ))}
          </div>
          {weeks.map((week) => (
            <div key={week.key} role="group" aria-label={periodLabel(week.key)} data-week={week.key} className="grid grid-cols-7 gap-0.5 cq-md:gap-1">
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
        <section aria-label="Picked Day" className="bg-card grid min-w-0 gap-2 rounded-lg border p-3 cq-md:p-4">
          {/* 44 px high to touch in the narrow layout. */}
          <button type="button" onClick={() => go("page", date)} className="hover:text-primary focus-visible:ring-ring/50 flex w-fit max-w-full items-center rounded-md text-left font-medium outline-none focus-visible:ring-3 cq-max-md:min-h-11">
            {formatHuman(date)}
          </button>
          {written.has(date) && note ? (
            <MarkdownView body={note.body} index={index} docDate={date} hideOwnDaylog compact origin={note.id} />
          ) : (
            <p className="text-muted-foreground text-sm">Nothing written.</p>
          )}
          <Button variant="outline" size={narrow ? "touch" : "sm"} className="w-fit" onClick={() => go("page", date)}>
            <BookOpen /> Open page
          </Button>
        </section>
      </div>
    </div>
  );
}

/** A day mark that holds a Mood (it has a colour), as its label and colour; none when the date holds nothing. */
function moodOf(mark: SurfaceDayMark | undefined): { label: string; color: string } | undefined {
  return mark?.color ? { label: mark.label, color: mark.color } : undefined;
}

/**
 * One day's square: its number, and its marks: today's number in a filled
 * disc, the picked day ringed, a written day boxed, a day ahead dashed and
 * faded, its Mood's face on its colour, a camera for photos. Its opening words
 * show from the middle width up, cut to the lines there is room for. Drawn
 * again only when its own props change.
 */
const MonthDay = memo(function MonthDay({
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
        "hover:bg-accent focus-visible:ring-ring/50 flex min-h-11 min-w-0 flex-col gap-0.5 overflow-hidden rounded-md border p-1 text-left outline-none focus-visible:ring-3 cq-md:h-24 cq-md:p-1.5",
        written ? "bg-card border-border" : "border-transparent",
        ahead && "border-border border-dashed",
        picked && "ring-primary ring-2",
      )}
    >
      <span className="flex w-full min-w-0 items-center gap-0.5">
        <span className={cn("text-2xs grid size-5 shrink-0 place-items-center rounded-full tabular-nums cq-md:text-xs", today ? "bg-primary text-primary-foreground font-medium" : written ? "font-medium" : "text-muted-foreground", ahead && "faded-60")}>
          {Number(date.slice(-2))}
        </span>
        {mood && (
          <span data-mood aria-hidden className="text-2xs grid size-5 shrink-0 place-items-center rounded-full" style={{ background: `color-mix(in oklab, ${mood.color} 35%, transparent)` }}>
            {faceOf(mood.label)}
          </span>
        )}
        {photo && <Camera data-photo aria-hidden className="text-muted-foreground size-3 shrink-0" />}
      </span>
      {words && <span className="text-muted-foreground hidden text-xs cq-md:line-clamp-2 cq-xl:line-clamp-3">{words}</span>}
    </button>
  );
});


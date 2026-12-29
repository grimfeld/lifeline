import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router";
import { Button, EmptyState, cn, useNarrow } from "@lifeline/ui";
import { excerpt, formatHuman, type DateStr, type LinkIndex } from "@lifeline/core";
import { MarkdownView } from "@lifeline/editor";
import { BookOpen, ChevronDown, ChevronRight, PenLine } from "lucide-react";
import { closeRange, daysRows, daysWindow, growWindow, type DaysRange, type DaysRow, type DaysWindow } from "../domain/days";
import type { Distance } from "../domain/distance";
import { ownWords } from "../domain/written";
import { periodLabel } from "../domain/periods";
import { periodHref, type Note } from "../domain/types";

type DayRow = Extract<DaysRow, { kind: "day" }>;
type QuietRow = Extract<DaysRow, { kind: "quiet" }>;

/** How much of a Day's or a review's own words a row holds: more than two lines can show, so the ellipsis is the box's, not a count's. */
const OPENING = 400;

/** The opening words of a Day or a review: its own, without their Markdown. */
const openingWords = (body: string | undefined) => excerpt(ownWords(body ?? ""), OPENING);

/**
 * The Journal at Days (ADR 0146): the written Days one under the other,
 * newest first, from the open Day's week down, 14 at a time and more as the
 * end comes into view. A run of quiet days is one line that opens to them;
 * each week has a line leading to its review (`weeks`). The open Day shows in full, to read: writing happens at
 * Page. Picking another Day opens it here; picking the open one again, or
 * Open page, goes to Page. `written` comes from `writtenDates`, `go` moves
 * to a distance and a Day.
 */
export function DaysScreen({
  dailies,
  weeks,
  written,
  date,
  today,
  loaded,
  index,
  go,
}: {
  dailies: readonly Note[];
  /** The week reviews. */
  weeks: readonly Note[];
  written: ReadonlySet<string>;
  date: DateStr;
  today: DateStr;
  /** Whether the store has been read: until then nothing shows, not even the empty state. */
  loaded: boolean;
  index: LinkIndex;
  go: (distance: Distance, date: DateStr) => void;
}) {
  const [opened, setOpened] = useState<DaysRange[]>([]);
  const rows = useMemo(() => daysRows(written, date, opened), [written, date, opened]);
  const byDate = useMemo(() => new Map(dailies.map((n) => [n.title, n])), [dailies]);
  const byWeek = useMemo(() => new Map(weeks.map((n) => [n.title, n])), [weeks]);
  const at = rows.findIndex((r) => r.kind === "day" && r.date === date);
  const [asked, setAsked] = useState<(DaysWindow & { date: DateStr }) | null>(null);
  // The window kept while the open Day is the one it was asked at or is in it (opening a quiet run can push it past); a Day opened from elsewhere (Today, a key, the picker) starts a new one at it.
  const win = asked && (asked.date === date || (at >= asked.from && at < asked.to)) ? { from: asked.from, to: Math.min(asked.to, rows.length) } : daysWindow(rows, date);
  const keep = (next: DaysWindow) => setAsked({ from: next.from, to: next.to, date });

  const toggle = (row: QuietRow) => {
    const next = row.opened ? closeRange(opened, row) : [...opened, { from: row.from, to: row.to }];
    setOpened(next);
    // The line stays where it is; opening it draws the first of its days at once.
    const after = daysRows(written, date, next);
    const line = after.findIndex((r) => r.kind === "quiet" && r.to === row.to);
    keep({ from: win.from, to: row.opened ? Math.min(win.to, after.length) : Math.max(win.to, growWindow(after, { from: win.from, to: line + 1 }, "older").to) });
  };

  const end = useRef<HTMLLIElement>(null);
  useEffect(() => {
    const el = end.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    // Watched afresh after each growth, so an end still in view grows the list again.
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) keep(growWindow(rows, win, "older"));
    });
    io.observe(el);
    return () => io.disconnect();
  }, [win.from, win.to, rows]); // eslint-disable-line react-hooks/exhaustive-deps -- `win` is new each render; its bounds are what matter

  const open = useRef<HTMLLIElement>(null);
  const arrived = useRef(false);
  // Again once the store has been read: until then the open Day isn't drawn. On arrival it goes to the top (the reading mode may still be loading, so its words come after this scroll and grow it downwards); from then on, only as far as it takes.
  useEffect(() => {
    if (!open.current) return;
    open.current.scrollIntoView?.({ block: arrived.current ? "nearest" : "start" });
    arrived.current = true;
  }, [date, loaded]);

  // Newer Days are drawn above what is being read: the list keeps its distance from the end, so that stays where it was.
  const scroller = useRef<HTMLDivElement>(null);
  const fromEnd = useRef<number | null>(null);
  const showNewer = () => {
    const el = scroller.current;
    if (el) fromEnd.current = el.scrollHeight - el.scrollTop;
    keep(growWindow(rows, win, "newer"));
  };
  useLayoutEffect(() => {
    const el = scroller.current;
    if (el && fromEnd.current !== null) el.scrollTop = el.scrollHeight - fromEnd.current;
    fromEnd.current = null;
  }, [win.from]);
  const narrow = useNarrow();

  // A Day picked from the list keeps the focus, on its date: the row it was picked from is gone, and Enter again goes to Page. Moved some other way (a key, Today, the picker), the focus stays where it was.
  const picked = useRef<DateStr | null>(null);
  const openDate = useRef<HTMLButtonElement>(null);
  // One function for every row, so a drawn row is skipped when the list grows or the open Day moves: `go` is new each render.
  const latestGo = useRef(go);
  latestGo.current = go;
  const pick = useCallback((day: DateStr) => {
    picked.current = day;
    latestGo.current("days", day);
  }, []);
  useEffect(() => {
    if (picked.current === date) openDate.current?.focus({ preventScroll: true });
    picked.current = null;
  }, [date]);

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

  return (
    <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto">
      <ol aria-label="Days" className="mx-auto grid w-full max-w-3xl gap-2 p-4 cq-md:p-6">
        {win.from > 0 && (
          <li className="flex justify-center">
            <Button variant="ghost" size={narrow ? "touch" : "sm"} onClick={showNewer}>
              Newer Days
            </Button>
          </li>
        )}
        {rows.slice(win.from, win.to).map((row) => {
          if (row.kind === "week") return <WeekLine key={row.key} week={row.key} review={byWeek.get(row.key)?.body} />;
          if (row.kind === "quiet") return <QuietLine key={`quiet-${row.to}`} row={row} toggle={toggle} />;
          if (row.date === date) return <OpenDay key={row.date} ref={open} dateRef={openDate} row={row} note={byDate.get(row.date)} index={index} go={go} />;
          return <DayLine key={row.date} date={row.date} written={row.written} body={byDate.get(row.date)?.body} pick={pick} />;
        })}
        {win.to < rows.length && <li ref={end} aria-hidden className="h-px" />}
      </ol>
    </div>
  );
}

/** A closed Day's row: its date and its opening words, cut to two lines. Picking it opens it in the list. Drawn again only when its own props change. */
const DayLine = memo(function DayLine({ date, written, body, pick }: { date: DateStr; written: boolean; body: string | undefined; pick: (date: DateStr) => void }) {
  return (
    <li data-date={date}>
      <button
        type="button"
        onClick={() => pick(date)}
        className="hover:bg-accent focus-visible:ring-ring/(--focus-share) flex min-h-11 w-full min-w-0 flex-col items-start gap-1 rounded-lg border p-3 text-left outline-none focus-visible:ring-3"
      >
        <span className="title-part-sm font-medium">{formatHuman(date)}</span>
        <span className="text-muted-foreground font-reading line-clamp-2 text-sm">{written ? openingWords(body) : "Nothing written."}</span>
      </button>
    </li>
  );
});

/** A week's line: its review's opening words (`review` its body), cut to the lines there is room for, or Write the review. It leads to the review. Drawn again only when its own props change. */
const WeekLine = memo(function WeekLine({ week, review }: { week: string; review: string | undefined }) {
  const words = openingWords(review);
  return (
    <li className="min-w-0 pt-2">
      <Link to={periodHref(week)} className="hover:bg-accent focus-visible:ring-ring/(--focus-share) grid min-h-11 min-w-0 content-center gap-1 rounded-lg px-3 py-1 outline-none focus-visible:ring-3">
        <span className="text-muted-foreground text-sm font-medium">{periodLabel(week)}</span>
        {words ? <span className="font-reading line-clamp-2 text-sm cq-md:line-clamp-3">{words}</span> : <span className="text-primary text-sm">Write the review</span>}
      </Link>
    </li>
  );
});

/** A folded run of quiet days: one line, which opens to the days it holds and closes again. */
function QuietLine({ row, toggle }: { row: QuietRow; toggle: (row: QuietRow) => void }) {
  return (
    <li className="flex justify-center">
      <Button variant="ghost" size="touch" aria-expanded={row.opened} onClick={() => toggle(row)}>
        {row.opened ? <ChevronDown /> : <ChevronRight />}
        {row.count === 1 ? "1 quiet day" : `${row.count} quiet days`}
      </Button>
    </li>
  );
}

/** The open Day at Days: its date, which goes to Page, and its words in full, read through the editor's reading mode. */
function OpenDay({ ref, dateRef, row, note, index, go }: { ref: React.Ref<HTMLLIElement>; dateRef: React.Ref<HTMLButtonElement>; row: DayRow; note: Note | undefined; index: LinkIndex; go: (distance: Distance, date: DateStr) => void }) {
  const narrow = useNarrow();
  return (
    // `scroll-mt`: brought to the top, its week's line stays in view above it.
    <li ref={ref} data-date={row.date} aria-current="date" className={cn("bg-card grid scroll-mt-20 min-w-0 gap-2 rounded-lg border p-3 cq-md:p-4", "border-primary")}>
      {/* 44 px high to touch in the narrow layout. */}
      <button ref={dateRef} type="button" onClick={() => go("page", row.date)} className="hover:text-primary focus-visible:ring-ring/(--focus-share) flex w-fit max-w-full items-center title-part-day rounded-md text-left font-medium outline-none focus-visible:ring-3 cq-max-md:min-h-11">
        {formatHuman(row.date)}
      </button>
      {row.written && note ? (
        <MarkdownView body={note.body} index={index} docDate={row.date} hideOwnDaylog compact origin={note.id} />
      ) : (
        <p className="text-muted-foreground text-sm">Nothing written.</p>
      )}
      <Button variant="outline" size={narrow ? "touch" : "sm"} className="w-fit" onClick={() => go("page", row.date)}>
        <BookOpen /> Open page
      </Button>
    </li>
  );
}

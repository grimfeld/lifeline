import { useEffect, useMemo, useRef, useState } from "react";
import { Button, EmptyState, cn } from "@lifeline/ui";
import { formatHuman, type DateStr, type LinkIndex } from "@lifeline/core";
import { MarkdownView } from "@lifeline/editor";
import { BookOpen, PenLine } from "lucide-react";
import { daysRows, daysWindow, growWindow, type DaysRow, type DaysWindow } from "../domain/days";
import type { Distance } from "../domain/distance";
import { ownWords } from "../domain/written";
import type { Note } from "../domain/types";

/** How much of a Day's own words a row holds: more than two lines can show, so the ellipsis is the box's, not a count's. */
const OPENING = 400;

/**
 * The Journal at Days (ADR 0146): the written Days one under the other,
 * newest first, from the open Day down, 14 at a time and more as the end
 * comes into view. The open Day shows in full, to read: writing happens at
 * Page. Picking another Day opens it here; picking the open one again, or
 * Open page, goes to Page. `written` comes from `writtenDates`, `go` moves
 * to a distance and a Day.
 */
export function DaysScreen({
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
  const rows = useMemo(() => daysRows(written, date), [written, date]);
  const byDate = useMemo(() => new Map(dailies.map((n) => [n.title, n])), [dailies]);
  const at = rows.findIndex((r) => r.date === date);
  const [asked, setAsked] = useState<DaysWindow | null>(null);
  // The window kept while the open Day is in it; a Day opened from elsewhere (Today, a key, the picker) starts a new one at it.
  const win = asked && at >= asked.from && at < asked.to && asked.to <= rows.length ? asked : daysWindow(rows, date);

  const end = useRef<HTMLLIElement>(null);
  useEffect(() => {
    const el = end.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    // Watched afresh after each growth, so an end still in view grows the list again.
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) setAsked(growWindow(win, rows.length, "older"));
    });
    io.observe(el);
    return () => io.disconnect();
  }, [win.from, win.to, rows.length]); // eslint-disable-line react-hooks/exhaustive-deps -- `win` is new each render; its bounds are what matter

  const open = useRef<HTMLLIElement>(null);
  useEffect(() => {
    open.current?.scrollIntoView?.({ block: "nearest" });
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
    <div className="min-h-0 flex-1 overflow-y-auto">
      <ol aria-label="Days" className="mx-auto grid w-full max-w-3xl gap-2 p-4 cq-md:p-6">
        {win.from > 0 && (
          <li className="flex justify-center">
            <Button variant="ghost" size="sm" onClick={() => setAsked(growWindow(win, rows.length, "newer"))}>
              Newer Days
            </Button>
          </li>
        )}
        {rows.slice(win.from, win.to).map((row) =>
          row.date === date ? (
            <OpenDay key={row.date} ref={open} row={row} note={byDate.get(row.date)} index={index} go={go} />
          ) : (
            <li key={row.date} data-date={row.date}>
              <button
                type="button"
                onClick={() => go("days", row.date)}
                className="hover:bg-accent focus-visible:ring-ring/50 flex w-full min-w-0 flex-col items-start gap-1 rounded-lg border p-3 text-left outline-none focus-visible:ring-3"
              >
                <span className="text-sm font-medium">{formatHuman(row.date)}</span>
                <span className="text-muted-foreground line-clamp-2 text-sm">{ownWords(byDate.get(row.date)?.body ?? "").slice(0, OPENING)}</span>
              </button>
            </li>
          ),
        )}
        {win.to < rows.length && <li ref={end} aria-hidden className="h-px" />}
      </ol>
    </div>
  );
}

/** The open Day at Days: its date, which goes to Page, and its words in full, read through the editor's reading mode. */
function OpenDay({ ref, row, note, index, go }: { ref: React.Ref<HTMLLIElement>; row: DaysRow; note: Note | undefined; index: LinkIndex; go: (distance: Distance, date: DateStr) => void }) {
  return (
    <li ref={ref} data-date={row.date} aria-current="date" className={cn("bg-card grid min-w-0 gap-2 rounded-lg border p-3 cq-md:p-4", "border-primary")}>
      <button type="button" onClick={() => go("page", row.date)} className="hover:text-primary focus-visible:ring-ring/50 w-fit max-w-full rounded-md text-left font-medium outline-none focus-visible:ring-3">
        {formatHuman(row.date)}
      </button>
      {row.written && note ? (
        <MarkdownView body={note.body} index={index} docDate={row.date} hideOwnDaylog compact origin={note.id} />
      ) : (
        <p className="text-muted-foreground text-sm">Nothing written.</p>
      )}
      <Button variant="outline" size="sm" className="w-fit" onClick={() => go("page", row.date)}>
        <BookOpen /> Open page
      </Button>
    </li>
  );
}

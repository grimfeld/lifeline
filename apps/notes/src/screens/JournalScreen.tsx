import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { Button, DatePickerButton, PageHeader, PhoneDock, cn } from "@lifeline/ui";
import { addDays, documentType, formatHuman, todayStr, useDocuments, useLinkIndex, type DateStr } from "@lifeline/core";
import { DocumentEditor } from "@lifeline/editor";
import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight, PenLine } from "lucide-react";
import { dayLine, isCalendarDay } from "../domain/periods";
import { DAILY, JOURNAL_HREF, journalHref, type Note } from "../domain/types";
import { nearestWrittenDay, type Nearest } from "../domain/nearest";
import { isWrittenDay, writtenDates } from "../domain/written";
import { JournalAside, MarginButton, MarginSheetButton, useMargin } from "../components/JournalAside";
import { JournalFoot } from "../components/JournalFoot";
import { DayStrip } from "../components/DayStrip";
import { useJournalPaging } from "../components/useJournalPaging";
import { ensureDailyNote } from "../data/repo";

/**
 * /app/journal?d=YYYY-MM-DD — the Journal's Day page (ADR 0068): the Day
 * written in the Journal's own interface, opening on its words with What
 * happened folded under the date (ADR 0144), with a date toolbar (in the phone
 * dock above the Phone bar on a phone) and, on a wide desk, the margin beside
 * it: the Day's links first (its Memories, the names it could link, what links
 * to it, its local graph), then the month, the reviews the day belongs to and
 * the same day in earlier years, shown or hidden there with its button or
 * `Ctrl+\`; below the desk's width one button opens it as a Sheet.
 * Today's Day is created on first visit so writing can start immediately.
 * Under the body, its foot leads to the day before and the day after.
 */
export function JournalScreen() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const today = todayStr();
  const date: DateStr = isCalendarDay(params.get("d") ?? "") ? params.get("d")! : today;
  const dailies = useDocuments<Note>(DAILY);
  const index = useLinkIndex();
  const note = dailies.find((n) => n.title === date);
  const def = documentType(DAILY);
  const Icon = def?.icon;
  const go = (d: DateStr) => navigate(journalHref(d, today));
  useJournalPaging(dailies, date, go);
  const line = dayLine(date, today);
  const heading = (
    <>
      {line.date} <span className="text-muted-foreground text-sm font-normal whitespace-nowrap">· {line.note}</span>
    </>
  );
  const written = writtenDates(dailies);
  // A Day holding only its Template is not written either: both offer the nearest written Days.
  const near = isWrittenDay(note) ? undefined : nearestWrittenDay(dailies, date);
  const margin = useMargin();
  const strip = Array.from({ length: 14 }, (_, i) => addDays(date, i - 10));

  const [creating, setCreating] = useState(false);
  useEffect(() => {
    if (date !== today || note || creating) return;
    setCreating(true);
    void ensureDailyNote(today).finally(() => setCreating(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed on the Day and its note's id; `creating` only guards a second create and must not re-run it
  }, [date, today, note?.id]);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <PhoneDock>
        <div className="flex items-center gap-2 border-b px-4 py-1.5 max-md:contents">
          <Button size="icon" variant="ghost" className="size-7" onClick={() => go(addDays(date, -1))} aria-label="Previous day">
            <ChevronLeft />
          </Button>
          <Button size="icon" variant="ghost" className="size-7" onClick={() => go(addDays(date, 1))} aria-label="Next day">
            <ChevronRight />
          </Button>
          <Button variant={date === today ? "secondary" : "outline"} className="h-7" onClick={() => go(today)}>
            Today
          </Button>
          <DatePickerButton aria-label="Jump to date" variant="ghost" size="icon-sm" value={date} onPick={go} />
          <MarginSheetButton date={date} doc={note} index={index} />
          <MarginButton margin={margin} docId={note?.id} index={index} />
          <div role="group" aria-label="Days around" className="hidden items-center gap-1 cq-xl:flex">
            {strip.map((d) => (
              <button
                key={d}
                onClick={() => go(d)}
                title={formatHuman(d)}
                aria-label={written.has(d) ? `${d}, written` : d}
                className={cn(
                  "text-2xs size-6 rounded tabular-nums",
                  d === date ? "bg-primary text-primary-foreground" : written.has(d) ? "bg-muted hover:bg-accent" : cn("hover:bg-accent", d > today ? "text-muted-foreground" : "dark:text-muted-foreground"),
                  d > today && "dark:opacity-40",
                )}
              >
                {Number(d.slice(-2))}
              </button>
            ))}
          </div>
          <div className="text-muted-foreground ml-auto truncate text-xs max-md:hidden">{note?.folder ? `/ ${note.folder.split("/").join(" / ")} /` : ""}</div>
        </div>
      </PhoneDock>
      <div className="flex min-h-0 flex-1">
        {/* With the margin hidden at the desk, the Day keeps a readable width rather than the whole desk; below it (a Sheet there) it keeps the narrow layout's full width. */}
        <div className={cn("group/day flex min-w-0 flex-1 flex-col", !margin.shown && margin.desk && "mx-auto max-w-3xl")}>
          {note ? (
            <>
              {near && <NearestDays near={near} today={today} className="border-b px-4 py-1" />}
              {/* What happened sits under the date, so the Day's own block in the text is left out here (ADR 0144). */}
              <DocumentEditor
                key={note.id}
                doc={note}
                def={def}
                index={index}
                docDate={date}
                hideOwnDaylog
                dateHeading={heading}
                banner={(body) => <DayStrip key={date} date={date} today={today} body={body} />}
                autoFocus={date === today}
                linksPanel={false}
                onDeleted={() => navigate(JOURNAL_HREF)}
              />
            </>
          ) : (
            <div className="flex min-h-0 min-w-0 flex-1 flex-col">
              {/* The date and its strip as on a written Day; showing them makes nothing. */}
              <div className="flex items-center gap-2 border-b px-3 py-2 cq-md:min-h-12 cq-md:px-4">
                {Icon && <Icon className="text-muted-foreground size-4 shrink-0" />}
                <PageHeader className="contents" title={heading} />
              </div>
              <DayStrip key={date} date={date} today={today} body="" />
              <div className="text-muted-foreground flex min-h-0 flex-1 flex-col items-center justify-center-safe gap-3 overflow-y-auto p-4 text-center text-sm">
                <div>
                  Nothing written on <span className="text-foreground font-medium">{formatHuman(date)}</span>.
                </div>
                <Button onClick={() => void ensureDailyNote(date)}>
                  <PenLine /> Start writing
                </Button>
                {near && <NearestDays near={near} today={today} />}
              </div>
            </div>
          )}
          <JournalFoot date={date} today={today} written={written} />
        </div>
        {/* Kept on a date with no Day, so the calendar stays to carry on from (#206). Drawn at the desk only: below it the margin is a Sheet, and an unseen column would still run its graph. */}
        {margin.shown && margin.desk && <JournalAside date={date} doc={note} columnRef={margin.columnRef} />}
      </div>
    </div>
  );
}

/** Links to the nearest written Day before and after an unwritten date, each with its date; nothing when there is none either way. */
function NearestDays({ near, today, className }: { near: Nearest<DateStr>; today: DateStr; className?: string }) {
  if (!near.before && !near.after) return null;
  return (
    <nav aria-label="Nearest written Days" className={cn("flex max-w-full flex-wrap items-center justify-center gap-2", className)}>
      {near.before && (
        <Button asChild size="sm" variant="ghost" className="max-w-full min-w-0">
          <Link to={journalHref(near.before, today)} aria-label={`Previous written Day, ${formatHuman(near.before)}`}>
            <ArrowLeft /> <span className="truncate">{formatHuman(near.before)}</span>
          </Link>
        </Button>
      )}
      {near.after && (
        <Button asChild size="sm" variant="ghost" className="max-w-full min-w-0">
          <Link to={journalHref(near.after, today)} aria-label={`Next written Day, ${formatHuman(near.after)}`}>
            <span className="truncate">{formatHuman(near.after)}</span> <ArrowRight />
          </Link>
        </Button>
      )}
    </nav>
  );
}

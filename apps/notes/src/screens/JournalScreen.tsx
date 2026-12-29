import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { Button, DatePickerButton, PageHeader, PhoneDock, ToggleGroup, ToggleGroupItem, cn, usePhone, useSwipe } from "@lifeline/ui";
import { addDays, documentType, documentsOf, formatHuman, todayStr, useCurrentWorkspaceId, useLinkIndex, useLiveQuery, type DateStr } from "@lifeline/core";
import { DocumentEditor, MarginButton, useMargin } from "@lifeline/editor";
import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight, PenLine } from "lucide-react";
import { dayLine, isLongDayLine, periodKey, periodLabel } from "../domain/periods";
import { distanceHref, readAddress, type Distance } from "../domain/distance";
import { DAILY, JOURNAL_HREF, MONTH, QUARTER, WEEK, YEAR, journalHref, type Note } from "../domain/types";
import { nearestWrittenDay, type Nearest } from "../domain/nearest";
import { isWrittenDay, writtenDates } from "../domain/written";
import { JournalAside, MarginSheetButton } from "../components/JournalAside";
import { JournalFoot } from "../components/JournalFoot";
import { DayStrip } from "../components/DayStrip";
import { DaysStats } from "../components/DaysStats";
import { useJournalPaging } from "../components/useJournalPaging";
import { DAY_STEP, STEP_NAME } from "../domain/paging";
import { ensureDailyNote } from "../data/repo";
import { DaysScreen } from "./DaysScreen";
import { MonthScreen } from "./MonthScreen";
import { YearScreen } from "./YearScreen";

/**
 * /app/journal?d=YYYY-MM-DD&z=days — the Journal, at a distance (ADR 0146):
 * Page (no `z`), Days (`DaysScreen`), Month
 * (`MonthScreen`) or Year (`YearScreen`), each but Page with `DaysStats` beside it, chosen by tabs with the date controls; each keeps the open
 * Day, every date control keeps the distance, and previous and next step by
 * the distance's step (a month at Month, a year at Year).
 *
 * At Page, the Journal's Day page (ADR 0068): the Day
 * written in the Journal's own interface, opening on its words with What
 * happened folded under the date (ADR 0144), with a date toolbar (in the phone
 * dock above the Phone bar on a phone) and, on a wide desk, the margin beside
 * it: the Day's links first (its Memories, the names it could link, what links
 * to it, its local graph), then the month, the reviews the day belongs to and
 * the same day in earlier years, shown or hidden there with its button or
 * `Ctrl+\`; below the desk's width one button opens it as a Sheet.
 * Today's Day is created on first visit to its Page so writing can start immediately; Days, Month and Year only read.
 * Under the body, its foot leads to the day before and the day after.
 */
export function JournalScreen() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const today = todayStr();
  const { distance, date } = readAddress(params, today);
  // Undefined until the store has been read, so Days can wait rather than say nothing is written.
  const wsId = useCurrentWorkspaceId();
  const read = useLiveQuery(() => documentsOf<Note>(DAILY), [wsId]);
  const dailies = read ?? NO_DAYS;
  const weeks = useLiveQuery(() => documentsOf<Note>(WEEK), [wsId]);
  const longer = useLiveQuery(async () => (await Promise.all([MONTH, QUARTER, YEAR].map((type) => documentsOf<Note>(type)))).flat(), [wsId]);
  const reviews = useMemo(() => [...(weeks ?? NO_DAYS), ...(longer ?? NO_DAYS)], [weeks, longer]);
  const index = useLinkIndex();
  const note = dailies.find((n) => n.title === date);
  const def = documentType(DAILY);
  const Icon = def?.icon;
  const goTo = (z: Distance, d: DateStr) => navigate(distanceHref(z, d, today));
  // Every date control keeps the distance: Today returns to today where you are.
  const go = (d: DateStr) => goTo(distance, d);
  useJournalPaging(dailies, date, go, distance);
  // On a phone, swiping sideways on Page goes to the day before or after.
  const phone = usePhone();
  // The day last swiped to, until its page shows: a second swipe before that steps on from there, as the keys do.
  const swiped = useRef(date);
  useEffect(() => {
    swiped.current = date;
  }, [date]);
  const swipe = useSwipe((by) => go((swiped.current = addDays(swiped.current, by))), phone && distance === "page");
  const line = dayLine(date, today);
  const heading = (
    <>
      <span className="title-day" data-long={isLongDayLine(line.date) || undefined}>{line.date}</span> <span className="text-muted-foreground text-sm font-normal whitespace-nowrap">· {line.note}</span>
    </>
  );
  const written = useMemo(() => writtenDates(dailies), [dailies]);
  // A Day holding only its Template is not written either: both offer the nearest written Days, at Page (Days lists them all).
  const near = distance !== "page" || isWrittenDay(note) ? undefined : nearestWrittenDay(dailies, date);
  const margin = useMargin();
  const strip = Array.from({ length: 14 }, (_, i) => addDays(date, i - 10));

  const [creating, setCreating] = useState(false);
  useEffect(() => {
    // At Page only, where it is written: reading at Days, Month or Year makes no Day.
    if (distance !== "page" || date !== today || note || creating) return;
    setCreating(true);
    void ensureDailyNote(today).finally(() => setCreating(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed on the distance, the Day and its note's id; `creating` only guards a second create and must not re-run it
  }, [distance, date, today, note?.id]);

  // Page and Days read a Day down the page.
  const readDown = distance === "page" || distance === "days";

  return (
    <div className="flex h-full min-h-0 flex-col">
      <PhoneDock>
        <div className="flex items-center gap-2 border-b px-4 py-1.5 max-md:contents">
          <PhoneDock order={1}>
            {/* A select under a thumb on a phone, 44 px high there. Like the Margin button it grows into the line's padding, so the line stays low and a short screen keeps the caret in sight; it draws no box, which the line would cut. */}
            <ToggleGroup aria-label="Distance" size="touch" className="cq-max-md:-my-2 cq-max-md:border-transparent cq-max-md:bg-transparent dark:cq-max-md:bg-transparent" value={distance} onValueChange={(z) => goTo(z as Distance, date)}>
              <ToggleGroupItem value="page">Page</ToggleGroupItem>
              <ToggleGroupItem value="days">Days</ToggleGroupItem>
              <ToggleGroupItem value="month">Month</ToggleGroupItem>
              <ToggleGroupItem value="year">Year</ToggleGroupItem>
            </ToggleGroup>
          </PhoneDock>
          <Button size="icon-sm" variant="ghost" onClick={() => go(DAY_STEP[distance](date, -1))} aria-label={stepName(distance, date, -1)}>
            <ChevronLeft />
          </Button>
          <Button size="icon-sm" variant="ghost" onClick={() => go(DAY_STEP[distance](date, 1))} aria-label={stepName(distance, date, 1)}>
            <ChevronRight />
          </Button>
          <Button variant={date === today ? "secondary" : "outline"} className="h-7" onClick={() => go(today)}>
            Today
          </Button>
          <DatePickerButton aria-label="Jump to date" variant="ghost" size="icon-sm" value={date} onPick={go} />
          <MarginSheetButton date={date} doc={note} index={index} stats={distance !== "page"} />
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
                  d > today && "dark:faded-40",
                )}
              >
                {Number(d.slice(-2))}
              </button>
            ))}
          </div>
          <div className="text-muted-foreground ml-auto truncate text-xs max-md:hidden">{note?.folder ? `/ ${note.folder.split("/").join(" / ")} /` : ""}</div>
        </div>
      </PhoneDock>
      {/* Where a Day is read down the page, its column is a sheet with a surround (#885). */}
      <div className={cn("flex min-h-0 flex-1", readDown && "bg-page-surround")}>
        {/* With the margin hidden at the desk, the Day keeps a readable width rather than the whole desk; below it (a Sheet there) it keeps the narrow layout's full width. Month takes the width, for the month and the picked Day beside it, and Year for its months. */}
        <div className={cn("group/day flex min-w-0 flex-1 flex-col", distance === "page" && "page-sheet", !margin.shown && margin.desk && readDown && "mx-auto max-w-3xl")} {...swipe}>
          {distance === "days" ? (
            <DaysScreen dailies={dailies} weeks={weeks ?? NO_DAYS} written={written} date={date} today={today} loaded={read !== undefined && weeks !== undefined} index={index} go={goTo} />
          ) : distance === "month" ? (
            <MonthScreen dailies={dailies} reviews={reviews} written={written} date={date} today={today} loaded={read !== undefined && weeks !== undefined && longer !== undefined} index={index} go={goTo} />
          ) : distance === "year" ? (
            <YearScreen dailies={dailies} reviews={reviews} written={written} date={date} today={today} loaded={read !== undefined && longer !== undefined} go={goTo} />
          ) : note ? (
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
          {distance === "page" && <JournalFoot date={date} today={today} written={written} />}
        </div>
        {/* Beside Days and Month at the desk, the margin shown or not; below it, in the margin's Calendar tab. */}
        {distance !== "page" && margin.desk && written.size > 0 && (
          <aside className="w-48 shrink-0 overflow-y-auto border-l p-3" aria-label="Writing">
            <DaysStats dailies={dailies} written={written} today={today} />
          </aside>
        )}
        {/* Kept on a date with no Day, so the calendar stays to carry on from (#206). Drawn at the desk only: below it the margin is a Sheet, and an unseen column would still run its graph. */}
        {margin.shown && margin.desk && <JournalAside date={date} doc={note} columnRef={margin.columnRef} />}
      </div>
    </div>
  );
}

const NO_DAYS: Note[] = [];

/** Previous and next's names: what they move by; at Month and Year also the month or year they go to, apart from the margin calendar's own "Next month". */
function stepName(distance: Distance, date: DateStr, by: -1 | 1): string {
  const name = `${by < 0 ? "Previous" : "Next"} ${STEP_NAME[distance]}`;
  if (distance === "year") return `${name}, ${DAY_STEP.year(date, by).slice(0, 4)}`;
  return distance === "month" ? `${name}, ${periodLabel(periodKey("month", DAY_STEP.month(date, by)))}` : name;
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

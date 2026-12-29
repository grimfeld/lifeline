import { useMemo, type Ref } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { excerpt, formatHuman, todayStr, useAllDocumentsFresh, useLinkIndex, useUnlinkedIn, type DateStr, type Document, type LinkIndex } from "@lifeline/core";
import { cn, useNarrow } from "@lifeline/ui";
import { MarginColumn, MarginPart, MarginSheet } from "@lifeline/editor";
import { useNotes } from "../data/repo";
import { marginTabs, type MarginTab } from "../domain/margin";
import { distanceHref, readAddress } from "../domain/distance";
import { onThisDay } from "../domain/journalStats";
import { writtenReviews } from "../domain/reviews";
import { writtenDates } from "../domain/written";
import { PERIOD_KINDS, PERIOD_LABELS, periodKey, periodLabel, periodRange } from "../domain/periods";
import { DAILY, journalHref, periodHref, type Note } from "../domain/types";
import { DaysStats } from "./DaysStats";
import { JournalCalendar } from "./JournalCalendar";
import { JournalLinks } from "./JournalLinks";
import { PeriodReports } from "./TypeReports";

/**
 * The margin beside a Day (CONTEXT.md "Margin", ADR 0068): the Day's links
 * first — its Memories, the names it could link, what links to it and its
 * local graph — then the Journal's own sections (`JournalSections`): the
 * calendar, Reviews and On this day. On a date with no Day it stays, less the
 * links: there is no Document to link from. Shown or hidden at the desk with
 * `MarginButton` or `Ctrl+\` (`useMargin`, from `@lifeline/editor`).
 */
export function JournalAside({ date, doc, columnRef }: { date: DateStr; doc?: Document; /** `Margin.columnRef`, so hiding the margin knows whether the focus was in it. */ columnRef?: Ref<HTMLElement> }) {
  const index = useLinkIndex();
  return (
    <MarginColumn columnRef={columnRef}>
      {doc && <JournalLinks docId={doc.id} doc={doc} index={index} graph />}
      <JournalSections date={date} open={date} />
    </MarginColumn>
  );
}

/**
 * The margin beside a Week, Month, Quarter or Year (ADR 0148), shown and
 * hidden as a Day's is (`useMargin`): its links, less the Day's local graph,
 * then the Journal's sections at the period's first day, then the period's
 * Reports. A period whose review isn't started keeps all but the links, so the
 * margin is never empty (#204). Below the desk's width `MarginSheetButton`
 * opens the same parts as one Sheet.
 */
export function PeriodAside({ docId, periodKey: key, columnRef }: { docId?: string; periodKey: string; /** `Margin.columnRef`. */ columnRef?: Ref<HTMLElement> }) {
  const index = useLinkIndex();
  const from = periodRange(key)?.from;
  return (
    <MarginColumn columnRef={columnRef}>
      {docId && <JournalLinks docId={docId} index={index} />}
      {from && <JournalSections date={from} />}
      <PeriodReports periodKey={key} index={index} />
    </MarginColumn>
  );
}

/**
 * What the margin beside a Day and a period's column both show around a
 * date: the calendar at its month (it pages by itself), the stretches the date
 * belongs to (each a review of its own) and the same day in earlier years.
 * `open` is the Day open beside it, if one is.
 */
function JournalSections({ date, open }: { date: DateStr; open?: DateStr }) {
  const journal = useJournalNotes();
  return (
    <>
      <MarginCalendar date={date} open={open} written={journal.written} />
      <MarginReviews date={date} notes={journal.notes} />
      <MarginOnThisDay date={date} dailies={journal.dailies} written={journal.written} />
    </>
  );
}

/** What the sections read from the store, worked out once for all of them: the notes, the Days among them and the dates written. */
interface JournalNotes {
  notes: Note[];
  dailies: Note[];
  written: Set<string>;
}

function useJournalNotes(): JournalNotes {
  const notes = useNotes();
  const dailies = useMemo(() => notes.filter((n) => n.type === DAILY), [notes]);
  const written = useMemo(() => writtenDates(dailies), [dailies]);
  return { notes, dailies, written };
}

/** The margin's month, paging by itself; a day picked opens at the distance the Journal is read at (and `onFollow` closes a Sheet). On a phone's Sheet (`touch`), 44 px to a thumb. */
function MarginCalendar({ date, open, written, touch, onFollow }: { date: DateStr; open?: DateStr; written: Set<string>; touch?: boolean; onFollow?: () => void }) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  return (
    <JournalCalendar
      date={date}
      open={open}
      written={written}
      touch={touch}
      onPick={(d) => {
        onFollow?.();
        const today = todayStr();
        navigate(distanceHref(readAddress(params, today).distance, d, today));
      }}
    />
  );
}

/** A section's heading: in the Sheet (`sheet`) for a screen reader alone, the tab's selector naming the part already. */
const heading = (sheet?: boolean) => (sheet ? "sr-only" : "text-muted-foreground text-sm font-medium");

/** A row of the margin: on a phone's Sheet (`touch`), 44 px to a thumb. */
const row = (touch?: boolean) => cn("hover:bg-accent min-w-0 rounded px-1.5 py-1", touch && "min-h-11");

/** The stretches the date belongs to, each a review of its own, marked when written. */
function MarginReviews({ date, notes, touch, sheet }: { date: DateStr; notes: Note[]; touch?: boolean; sheet?: boolean }) {
  const periods = useMemo(() => writtenReviews(notes), [notes]);
  return (
    <section className="grid gap-1">
      <h2 className={heading(sheet)}>Reviews</h2>
      {PERIOD_KINDS.map((k) => {
        const key = periodKey(k, date);
        return (
          <Link key={k} to={periodHref(key)} className={cn(row(touch), "flex items-center gap-2 text-sm")}>
            <span className="text-muted-foreground w-14 shrink-0 text-xs">{PERIOD_LABELS[k].one}</span>
            <span className="min-w-0 flex-1 truncate">{periodLabel(key)}</span>
            {periods.has(key) && (
              <>
                <span aria-hidden className="bg-primary size-1.5 shrink-0 rounded-full" />
                <span className="sr-only">, written</span>
              </>
            )}
          </Link>
        );
      })}
    </section>
  );
}

/** The same day in earlier years, each with the start of what was written. */
function MarginOnThisDay({ date, dailies, written, touch, sheet }: { date: DateStr; dailies: Note[]; written: Set<string>; touch?: boolean; sheet?: boolean }) {
  const fresh = useAllDocumentsFresh();
  const byDate = useMemo(() => new Map(dailies.map((n) => [n.title, n])), [dailies]);
  const earlier = useMemo(() => onThisDay([...written], date, { years: "all", alsoWeeks: false }), [written, date]);
  return (
    <section className="grid gap-1">
      <h2 className={heading(sheet)}>On this day</h2>
      {earlier.length === 0 ? (
        fresh && <p className="text-muted-foreground text-xs">Nothing from earlier years yet.</p>
      ) : (
        earlier.map((h) => (
          <Link key={h.date} to={journalHref(h.date)} className={cn(row(touch), "grid content-center gap-1")}>
            <span className="text-xs font-medium">{formatHuman(h.date)}</span>
            <span className="text-muted-foreground line-clamp-2 text-xs">{excerpt(byDate.get(h.date)?.body ?? "", 160)}</span>
          </Link>
        ))
      )}
    </section>
  );
}

const TAB_LABELS: Record<MarginTab, string> = { links: "Links", calendar: "Calendar", reviews: "Reviews", "on-this-day": "On this day", reports: "Reports" };

/**
 * Below the desk's width (a phone, a narrow Window), where the margin is no
 * column: one button (in the Phone dock on a phone) opening it as a bottom
 * Sheet, a tab for each of its parts — Links (on a Day or a started review),
 * Calendar, Reviews, On this day and, beside a review (`periodKey`, ADR 0148),
 * its Reports. Following anything in it (a link, a day, a review) closes it.
 * Its badge counts the page's names not linked. With `stats` (at Days and Month), the
 * Calendar tab also shows the writing streak and words (`DaysStats`).
 */
export function MarginSheetButton({ date, doc, index, periodKey: key, stats }: { date: DateStr; doc?: Document; index: LinkIndex; /** Beside a review: its key, for its Reports (and no Day open, nor local graph). */ periodKey?: string; stats?: boolean }) {
  const narrow = useNarrow();
  // No Document: no body to find names in, so none.
  const count = useUnlinkedIn(index, doc?.id ?? "").length;
  const tabs = marginTabs(!!doc, key ? "period" : "day").map((t) => ({ value: t, label: TAB_LABELS[t] }));
  return (
    <MarginSheet tabs={tabs} count={count}>
      {(close) => (
        <>
          {doc && (
            <MarginPart value="links" label={TAB_LABELS.links}>
              {/* A review's links as its column has them: no other Apps' panels and no local graph, those being a Day's. */}
              {key ? <JournalLinks docId={doc.id} index={index} onFollow={close} /> : <JournalLinks docId={doc.id} doc={doc} index={index} graph onFollow={close} />}
            </MarginPart>
          )}
          <SheetSections date={date} open={doc && !key ? date : undefined} touch={narrow} onFollow={close} stats={stats} />
          {key && (
            <MarginPart value="reports" label={TAB_LABELS.reports}>
              <SheetReports periodKey={key} index={index} onFollow={close} />
            </MarginPart>
          )}
        </>
      )}
    </MarginSheet>
  );
}

/**
 * A review's Reports in the Sheet: each Type's counts as its column shows them
 * (mentioned, seen and visited apart), or a line saying there are none. An
 * entry opened (a button, not a link) closes the Sheet too.
 */
function SheetReports({ periodKey: key, index, onFollow }: { periodKey: string; index: LinkIndex; onFollow: () => void }) {
  return (
    <div className="grid min-w-0 gap-4 text-sm">
      {/* Each Report draws nothing when it has no rows, so an empty wrapper means none at all. */}
      <div className="peer grid min-w-0 gap-4 empty:hidden" onClickCapture={(e) => (e.target as HTMLElement).closest("button") && onFollow()}>
        <PeriodReports periodKey={key} index={index} />
      </div>
      <p className="text-muted-foreground hidden text-xs peer-empty:block">No Reports for this stretch yet.</p>
    </div>
  );
}

/** The Sheet's Calendar, Reviews and On this day panels, reading the store once for the three. */
function SheetSections({ date, open, touch, onFollow, stats }: { date: DateStr; open?: DateStr; touch: boolean; onFollow: () => void; stats?: boolean }) {
  const journal = useJournalNotes();
  return (
    <>
      <MarginPart value="calendar" label={TAB_LABELS["calendar"]}>
        <MarginCalendar date={date} open={open} written={journal.written} touch={touch} onFollow={onFollow} />
        {stats && (
          <div className="mt-4">
            <DaysStats dailies={journal.dailies} written={journal.written} today={todayStr()} sheet />
          </div>
        )}
      </MarginPart>
      <MarginPart value="reviews" label={TAB_LABELS["reviews"]}>
        <MarginReviews date={date} notes={journal.notes} touch={touch} sheet />
      </MarginPart>
      <MarginPart value="on-this-day" label={TAB_LABELS["on-this-day"]}>
        <MarginOnThisDay date={date} dailies={journal.dailies} written={journal.written} touch={touch} sheet />
      </MarginPart>
    </>
  );
}

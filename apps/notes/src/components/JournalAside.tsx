import { useCallback, useEffect, useLayoutEffect, useMemo, useState, type Ref } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { chordLabel, excerpt, formatHuman, todayStr, useAllDocumentsFresh, useLinkIndex, useUnlinkedIn, type DateStr, type Document, type LinkIndex } from "@lifeline/core";
import { Button, Sheet, SheetContent, SheetTitle, Tabs, TabsContent, TabsList, TabsTrigger, Tip, cn, useNarrow } from "@lifeline/ui";
import { PanelBottomOpen, PanelRightClose, PanelRightOpen } from "lucide-react";
import { useNotes } from "../data/repo";
import { isMarginKey, marginShown, marginTab, marginTabs, marginToggleName, storeMargin, withUnlinked, type MarginTab } from "../domain/margin";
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
import { UnlinkedBadge } from "./UnlinkedBadge";

const ASIDE = "flex w-64 shrink-0 flex-col gap-5 overflow-y-auto border-l p-3 cq-max-lg:hidden";

/**
 * The margin beside a Day (CONTEXT.md "Margin", ADR 0068): the Day's links
 * first — its Memories, the names it could link, what links to it and its
 * local graph — then the Journal's own sections (`JournalSections`): the
 * calendar, Reviews and On this day. On a date with no Day it stays, less the
 * links: there is no Document to link from. Shown or hidden at the desk with
 * `MarginButton` or `Ctrl+\` (`useMargin`).
 */
export function JournalAside({ date, doc, columnRef }: { date: DateStr; doc?: Document; /** `Margin.columnRef`, so hiding the margin knows whether the focus was in it. */ columnRef?: Ref<HTMLElement> }) {
  const index = useLinkIndex();
  return (
    <aside ref={columnRef} className={ASIDE} aria-label="Journal">
      {doc && <JournalLinks docId={doc.id} doc={doc} index={index} graph />}
      <JournalSections date={date} open={date} />
    </aside>
  );
}

/** Whether the margin is shown, whether it is a column here, and the toggle its button and `Ctrl+\` share. */
export interface Margin {
  shown: boolean;
  /** At the desk's width (from `lg`), where the margin is a column: below it, it is a Sheet and its column isn't drawn. */
  desk: boolean;
  toggle: () => void;
  /** `MarginButton`'s ref: the button is laid out exactly where the margin is a column, so its box answers `desk`. */
  buttonRef: (el: HTMLButtonElement | null) => void;
  /** The column's ref (`JournalAside`): hidden with the focus in it, the margin leaves the focus on its button. */
  columnRef: (el: HTMLElement | null) => void;
}

/** Whether an element is laid out: `display: none` (a container query hiding it) leaves it no box. */
const laidOut = (el: Element | null) => !!el && el.getClientRects().length > 0;

/**
 * The margin's choice, kept on this device (shown until hidden), and `Ctrl+\`
 * (`⌘\` on a Mac) to show or hide it, wherever the focus is but a dialog. Below
 * the desk's width, where the margin is no column (its button hidden too), the
 * key does nothing, so the desk's choice stays as it was. Hiding it with the
 * focus inside leaves the focus on its button, not at the page's top.
 */
export function useMargin(): Margin {
  const [shown, setShown] = useState(() => marginShown(localStorage));
  const [button, setButton] = useState<HTMLButtonElement | null>(null);
  const [column, setColumn] = useState<HTMLElement | null>(null);
  const [desk, setDesk] = useState(false);
  const toggle = useCallback(() => {
    const next = !shown;
    storeMargin(localStorage, next);
    // Before the column goes, taking the focused element with it.
    if (!next && column?.contains(document.activeElement)) button?.focus();
    setShown(next);
  }, [shown, column, button]);
  // Laid out or not as the container query flips: a box appears or goes, and the observer sees its size change.
  useLayoutEffect(() => {
    setDesk(laidOut(button));
    if (!button || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => setDesk(laidOut(button)));
    ro.observe(button);
    return () => ro.disconnect();
  }, [button]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!isMarginKey(e) || !desk || (e.target instanceof HTMLElement && e.target.closest("[role='dialog']"))) return;
      e.preventDefault();
      toggle();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggle, desk]);
  return { shown, desk, toggle, buttonRef: setButton, columnRef: setColumn };
}

/**
 * At the desk (from `lg`, where the margin is a column), the button that
 * shows and hides it. Hidden, its badge counts the Day's names not linked.
 * Below `lg` `MarginSheetButton` opens the margin instead.
 */
export function MarginButton({ margin, docId, index }: { margin: Margin; docId?: string; index: LinkIndex }) {
  // No Day (`docId` unset): no body to find names in, so none.
  const unlinked = useUnlinkedIn(index, docId ?? "").length;
  const count = margin.shown ? 0 : unlinked;
  return (
    <Tip label={`${marginToggleName(margin.shown, count)} (${chordLabel("Mod+\\")})`}>
      <Button ref={margin.buttonRef} size="icon-sm" variant="ghost" className="relative shrink-0 cq-max-lg:hidden" onClick={margin.toggle}>
        {margin.shown ? <PanelRightClose /> : <PanelRightOpen />}
        <UnlinkedBadge count={count} />
      </Button>
    </Tip>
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
    <aside ref={columnRef} className={ASIDE} aria-label="Journal">
      {docId && <JournalLinks docId={docId} index={index} />}
      {from && <JournalSections date={from} />}
      <PeriodReports periodKey={key} index={index} />
    </aside>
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
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<MarginTab>("links");
  const narrow = useNarrow();
  const of = key ? "period" : "day";
  // No Document: no body to find names in, so none.
  const count = useUnlinkedIn(index, doc?.id ?? "").length;
  const tabs = marginTabs(!!doc, of);
  const tab = marginTab(!!doc, picked, of);
  const close = () => setOpen(false);
  // Narrow, the tabs are a select: no trigger is left for a panel to be labelled by, so each names itself.
  const panel = (t: MarginTab) => (narrow ? { "aria-label": TAB_LABELS[t], "aria-labelledby": undefined } : {});
  return (
    <>
      {/* ui-allow: control-size — a thumb's 44 px when narrow; the kit's touch size isn't an icon size, so the Phone dock's line would stretch it full width, and the line zeroes its items' min-width, hence a width. It grows into the line's padding (-my-2), so the line stays as low as its other buttons and a short screen keeps the caret in sight. */}
      <Button size="icon" variant="ghost" className={cn("relative shrink-0 cq-lg:hidden", narrow && "-my-2 min-h-11 w-11")} onClick={() => setOpen(true)} aria-label={withUnlinked("Margin", count)}>
        <PanelBottomOpen />
        <UnlinkedBadge count={count} />
      </Button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="bottom" aria-describedby={undefined} className="max-h-[80vh]">
          <SheetTitle>Margin</SheetTitle>
          <Tabs value={tab} onValueChange={(v) => setPicked(v as MarginTab)} className="min-h-0 flex-1">
            <div className="px-4">
              <TabsList aria-label="Part of the margin" className={cn("w-full", narrow && "min-h-11")}>
                {tabs.map((t) => (
                  <TabsTrigger key={t} value={t}>
                    {TAB_LABELS[t]}
                  </TabsTrigger>
                ))}
              </TabsList>
            </div>
            {/* A link followed (a Memory, a review, a day in an earlier year) closes the Sheet; the calendar's days and the links' graph say so themselves. */}
            <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4" onClickCapture={(e) => (e.target as HTMLElement).closest("a[href]") && close()}>
              {doc && (
                <TabsContent value="links" {...panel("links")}>
                  {/* A review's links as its column has them: no other Apps' panels and no local graph, those being a Day's. */}
                  {key ? <JournalLinks docId={doc.id} index={index} onFollow={close} /> : <JournalLinks docId={doc.id} doc={doc} index={index} graph onFollow={close} />}
                </TabsContent>
              )}
              <SheetSections date={date} open={doc && !key ? date : undefined} touch={narrow} panel={panel} onFollow={close} stats={stats} />
              {key && (
                <TabsContent value="reports" {...panel("reports")}>
                  <SheetReports periodKey={key} index={index} onFollow={close} />
                </TabsContent>
              )}
            </div>
          </Tabs>
        </SheetContent>
      </Sheet>
    </>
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
function SheetSections({ date, open, touch, panel, onFollow, stats }: { date: DateStr; open?: DateStr; touch: boolean; panel: (t: MarginTab) => object; onFollow: () => void; stats?: boolean }) {
  const journal = useJournalNotes();
  return (
    <>
      <TabsContent value="calendar" {...panel("calendar")}>
        <MarginCalendar date={date} open={open} written={journal.written} touch={touch} onFollow={onFollow} />
        {stats && (
          <div className="mt-4">
            <DaysStats dailies={journal.dailies} written={journal.written} today={todayStr()} sheet />
          </div>
        )}
      </TabsContent>
      <TabsContent value="reviews" {...panel("reviews")}>
        <MarginReviews date={date} notes={journal.notes} touch={touch} sheet />
      </TabsContent>
      <TabsContent value="on-this-day" {...panel("on-this-day")}>
        <MarginOnThisDay date={date} dailies={journal.dailies} written={journal.written} touch={touch} sheet />
      </TabsContent>
    </>
  );
}

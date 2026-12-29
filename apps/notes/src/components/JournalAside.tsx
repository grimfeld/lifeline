import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router";
import { chordLabel, excerpt, formatHuman, todayStr, useAllDocumentsFresh, useLinkIndex, useUnlinkedIn, type DateStr, type Document, type LinkIndex } from "@lifeline/core";
import { Button, Sheet, SheetContent, SheetTitle, Tabs, TabsContent, TabsList, TabsTrigger, Tooltip, TooltipContent, TooltipTrigger, cn, useNarrow } from "@lifeline/ui";
import { PanelBottomOpen, PanelRightClose, PanelRightOpen } from "lucide-react";
import { useNotes } from "../data/repo";
import { isMarginKey, marginButtonName, marginShown, marginTabs, marginToggleName, storeMargin, type MarginTab } from "../domain/margin";
import { onThisDay } from "../domain/journalStats";
import { writtenDates } from "../domain/written";
import { PERIOD_KINDS, PERIOD_LABELS, periodKey, periodLabel, periodRange } from "../domain/periods";
import { DAILY, PERIOD_TYPES, journalHref, periodHref } from "../domain/types";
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
export function JournalAside({ date, doc }: { date: DateStr; doc?: Document }) {
  const index = useLinkIndex();
  return (
    <aside className={ASIDE} aria-label="Journal">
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
  button: (el: HTMLButtonElement | null) => void;
}

/** Whether an element is laid out: `display: none` (a container query hiding it) leaves it no box. */
const laidOut = (el: Element | null) => !!el && el.getClientRects().length > 0;

/**
 * The margin's choice, kept on this device (shown until hidden), and `Ctrl+\`
 * (`⌘\` on a Mac) to show or hide it, wherever the focus is but a dialog. Below
 * the desk's width, where the margin is no column (its button hidden too), the
 * key does nothing, so the desk's choice stays as it was.
 */
export function useMargin(): Margin {
  const [shown, setShown] = useState(() => marginShown(localStorage));
  const [button, setButton] = useState<HTMLButtonElement | null>(null);
  const [desk, setDesk] = useState(false);
  const toggle = useCallback(() => {
    setShown((was) => {
      storeMargin(localStorage, !was);
      return !was;
    });
  }, []);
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
      if (!isMarginKey(e) || !laidOut(button) || (e.target instanceof HTMLElement && e.target.closest("[role='dialog']"))) return;
      e.preventDefault();
      toggle();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggle, button]);
  return { shown, desk, toggle, button: setButton };
}

/**
 * At the desk (from `lg`, where the margin is a column), the button that
 * shows and hides it. Hidden, its badge counts the Day's names not linked.
 * Below `lg` `MarginSheetButton` opens the margin instead.
 */
export function MarginButton({ margin, docId, index }: { margin: Margin; docId?: string; index: LinkIndex }) {
  const unlinked = useUnlinkedIn(index, docId ?? "").length;
  const count = docId && !margin.shown ? unlinked : 0;
  const name = marginToggleName(margin.shown, count);
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button ref={margin.button} size="icon-sm" variant="ghost" className="relative shrink-0 cq-max-lg:hidden" onClick={margin.toggle} aria-label={name}>
          {margin.shown ? <PanelRightClose /> : <PanelRightOpen />}
          <UnlinkedBadge count={count} />
        </Button>
      </TooltipTrigger>
      <TooltipContent>
        {name} · {chordLabel("Mod+\\")}
      </TooltipContent>
    </Tooltip>
  );
}

/**
 * The column beside a Week, Month, Quarter or Year (no margin: that is a
 * Day's): its links, less the Day's local graph, then the Journal's sections
 * at the period's first day, then the
 * period's Reports. A period whose review isn't started keeps all but the
 * links, so the column is never empty (#204).
 */
export function PeriodAside({ docId, periodKey: key }: { docId?: string; periodKey: string }) {
  const index = useLinkIndex();
  const from = periodRange(key)?.from;
  return (
    <aside className={ASIDE} aria-label="Journal">
      {docId && <JournalLinks docId={docId} index={index} />}
      {from && <JournalSections date={from} />}
      <PeriodReports periodKey={key} index={index} />
    </aside>
  );
}

/**
 * What the Journal's side column shows around a date, on a Day and on a period
 * alike: the calendar at its month (it pages by itself), the stretches the
 * date belongs to (each a review of its own) and the same day in earlier
 * years. `open` is the Day open beside it, if one is.
 */
function JournalSections({ date, open }: { date: DateStr; open?: DateStr }) {
  return (
    <>
      <MarginCalendar date={date} open={open} />
      <MarginReviews date={date} />
      <MarginOnThisDay date={date} />
    </>
  );
}

/** The Days written, by date, from the store. */
function useDailies() {
  const notes = useNotes();
  const dailies = useMemo(() => notes.filter((n) => n.type === DAILY), [notes]);
  const written = useMemo(() => writtenDates(dailies), [dailies]);
  return { dailies, written };
}

/** The margin's month, paging by itself; a day picked opens (and `onFollow` closes a Sheet). On a phone's Sheet (`touch`), 44 px to a thumb. */
function MarginCalendar({ date, open, touch, onFollow }: { date: DateStr; open?: DateStr; touch?: boolean; onFollow?: () => void }) {
  const navigate = useNavigate();
  const { written } = useDailies();
  return (
    <JournalCalendar
      date={date}
      open={open}
      written={written}
      touch={touch}
      onPick={(d) => {
        onFollow?.();
        navigate(journalHref(d, todayStr()));
      }}
    />
  );
}

/** A section's heading: in the Sheet (`sheet`) for a screen reader alone, the tab's selector naming the part already. */
const heading = (sheet?: boolean) => (sheet ? "sr-only" : "text-muted-foreground text-sm font-medium");

/** A row of the margin: on a phone's Sheet (`touch`), 44 px to a thumb. */
const row = (touch?: boolean) => cn("hover:bg-accent min-w-0 rounded px-1.5 py-1", touch && "min-h-11");

/** The stretches the date belongs to, each a review of its own, marked when written. */
function MarginReviews({ date, touch, sheet }: { date: DateStr; touch?: boolean; sheet?: boolean }) {
  const notes = useNotes();
  const periods = useMemo(() => new Set(notes.filter((n) => (PERIOD_TYPES as readonly string[]).includes(n.type)).map((n) => n.title)), [notes]);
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
function MarginOnThisDay({ date, touch, sheet }: { date: DateStr; touch?: boolean; sheet?: boolean }) {
  const fresh = useAllDocumentsFresh();
  const { dailies, written } = useDailies();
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

const TAB_LABELS: Record<MarginTab, string> = { links: "Links", calendar: "Calendar", reviews: "Reviews", "on-this-day": "On this day" };

/**
 * Below the desk's width (a phone, a narrow Window), where the margin is no
 * column: one button (in the Phone dock on a phone) opening it as a bottom
 * Sheet, a tab for each of its parts — Links (on a Day), Calendar, Reviews and
 * On this day. Following anything in it (a link, a day, a review) closes it.
 * Its badge counts the Day's names not linked.
 */
export function MarginSheetButton({ date, doc, index }: { date: DateStr; doc?: Document; index: LinkIndex }) {
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<MarginTab>("links");
  const narrow = useNarrow();
  const unlinked = useUnlinkedIn(index, doc?.id ?? "").length;
  const count = doc ? unlinked : 0;
  const tabs = marginTabs(!!doc);
  const tab = tabs.includes(picked) ? picked : tabs[0];
  const close = () => setOpen(false);
  // Narrow, the tabs are a select: no trigger is left for a panel to be labelled by, so each names itself.
  const panel = (t: MarginTab) => (narrow ? { "aria-label": TAB_LABELS[t], "aria-labelledby": undefined } : {});
  return (
    <>
      {/* ui-allow: control-size — a thumb's 44 px when narrow; the kit's touch size isn't an icon size, so the Phone dock's line would stretch it full width, and the line zeroes its items' min-width, hence a width. */}
      <Button size="icon" variant="ghost" className={cn("relative shrink-0 cq-lg:hidden", narrow && "min-h-11 w-11")} onClick={() => setOpen(true)} aria-label={marginButtonName(count)}>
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
                  <JournalLinks docId={doc.id} doc={doc} index={index} graph onFollow={close} />
                </TabsContent>
              )}
              <TabsContent value="calendar" {...panel("calendar")}>
                <MarginCalendar date={date} open={doc ? date : undefined} touch={narrow} onFollow={close} />
              </TabsContent>
              <TabsContent value="reviews" {...panel("reviews")}>
                <MarginReviews date={date} touch={narrow} sheet />
              </TabsContent>
              <TabsContent value="on-this-day" {...panel("on-this-day")}>
                <MarginOnThisDay date={date} touch={narrow} sheet />
              </TabsContent>
            </div>
          </Tabs>
        </SheetContent>
      </Sheet>
    </>
  );
}

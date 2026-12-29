import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router";
import { chordLabel, excerpt, formatHuman, todayStr, useAllDocumentsFresh, useLinkIndex, useUnlinkedIn, type DateStr, type Document, type LinkIndex } from "@lifeline/core";
import { Button, Tooltip, TooltipContent, TooltipTrigger } from "@lifeline/ui";
import { PanelRightClose, PanelRightOpen } from "lucide-react";
import { useNotes } from "../data/repo";
import { isMarginKey, marginShown, storeMargin } from "../domain/margin";
import { onThisDay } from "../domain/journalStats";
import { writtenDates } from "../domain/written";
import { PERIOD_KINDS, PERIOD_LABELS, periodKey, periodLabel, periodRange } from "../domain/periods";
import { DAILY, PERIOD_TYPES, journalHref, periodHref } from "../domain/types";
import { JournalCalendar } from "./JournalCalendar";
import { JournalLinks } from "./JournalLinks";
import { PeriodReports } from "./TypeReports";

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
      {doc && <JournalLinks docId={doc.id} doc={doc} index={index} />}
      <JournalSections date={date} open={date} />
    </aside>
  );
}

/** Whether the margin is shown, and the toggle its button and `Ctrl+\` share. */
export interface Margin {
  shown: boolean;
  toggle: () => void;
}

/**
 * The margin's choice, kept on this device (shown until hidden), and `Ctrl+\`
 * (`⌘\` on a Mac) to show or hide it, wherever the focus is but a dialog.
 */
export function useMargin(): Margin {
  const [shown, setShown] = useState(() => marginShown(localStorage));
  const toggle = useCallback(() => {
    setShown((was) => {
      storeMargin(localStorage, !was);
      return !was;
    });
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!isMarginKey(e) || (e.target instanceof HTMLElement && e.target.closest("[role='dialog']"))) return;
      e.preventDefault();
      toggle();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggle]);
  return { shown, toggle };
}

/**
 * At the desk (from `lg`, where the margin is a column), the button that
 * shows and hides it. Hidden, its badge counts the Day's names not linked.
 * Below `lg` the Links button opens the margin instead.
 */
export function MarginButton({ margin, docId, index }: { margin: Margin; docId?: string; index: LinkIndex }) {
  const unlinked = useUnlinkedIn(index, docId ?? "").length;
  const count = docId && !margin.shown ? unlinked : 0;
  const name = margin.shown ? "Hide margin" : count ? `Show margin, ${count} unlinked` : "Show margin";
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button size="icon-sm" variant="ghost" className="relative shrink-0 cq-max-lg:hidden" onClick={margin.toggle} aria-label={name}>
          {margin.shown ? <PanelRightClose /> : <PanelRightOpen />}
          {count > 0 && <span className="bg-primary text-primary-foreground text-2xs absolute -top-1 -right-1 min-w-4 rounded-full px-1 leading-4 tabular-nums">{count}</span>}
        </Button>
      </TooltipTrigger>
      <TooltipContent>
        {name} · {chordLabel("Mod+\\")}
      </TooltipContent>
    </Tooltip>
  );
}

/**
 * The side column beside a Week, Month, Quarter or Year: its links, as on a
 * Day, then the Journal's sections at the period's first day, then the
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
  const navigate = useNavigate();
  const notes = useNotes();
  const fresh = useAllDocumentsFresh();
  const dailies = useMemo(() => notes.filter((n) => n.type === DAILY), [notes]);
  const written = useMemo(() => writtenDates(dailies), [dailies]);
  const periods = useMemo(() => new Set(notes.filter((n) => (PERIOD_TYPES as readonly string[]).includes(n.type)).map((n) => n.title)), [notes]);
  const byDate = useMemo(() => new Map(dailies.map((n) => [n.title, n])), [dailies]);
  const earlier = useMemo(() => onThisDay([...written], date, { years: "all", alsoWeeks: false }), [written, date]);

  return (
    <>
      <JournalCalendar date={date} open={open} written={written} onPick={(d) => navigate(journalHref(d, todayStr()))} />
      <section className="grid gap-1">
        <h2 className="text-muted-foreground text-xs font-medium tracking-wide uppercase">Reviews</h2>
        {PERIOD_KINDS.map((k) => {
          const key = periodKey(k, date);
          return (
            <Link key={k} to={periodHref(key)} className="hover:bg-accent flex min-w-0 items-center gap-2 rounded px-1.5 py-1 text-sm">
              <span className="text-muted-foreground w-14 shrink-0 text-xs">{PERIOD_LABELS[k].one}</span>
              <span className="min-w-0 flex-1 truncate">{periodLabel(key)}</span>
              {periods.has(key) && <span className="bg-primary size-1.5 shrink-0 rounded-full" title="Written" />}
            </Link>
          );
        })}
      </section>
      <section className="grid gap-1">
        <h2 className="text-muted-foreground text-xs font-medium tracking-wide uppercase">On this day</h2>
        {earlier.length === 0 ? (
          fresh && <p className="text-muted-foreground text-xs">Nothing from earlier years yet.</p>
        ) : (
          earlier.map((h) => (
            <Link key={h.date} to={journalHref(h.date)} className="hover:bg-accent grid min-w-0 gap-1 rounded px-1.5 py-1">
              <span className="text-xs font-medium">{formatHuman(h.date)}</span>
              <span className="text-muted-foreground line-clamp-2 text-xs">{excerpt(byDate.get(h.date)?.body ?? "", 160)}</span>
            </Link>
          ))
        )}
      </section>
    </>
  );
}

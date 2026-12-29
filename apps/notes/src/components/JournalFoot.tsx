import { Link } from "react-router";
import { Button, cn, useNarrow } from "@lifeline/ui";
import type { DateStr } from "@lifeline/core";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { dayFoot, type FootDay } from "../domain/periods";
import { journalHref } from "../domain/types";

/**
 * The foot of a Day's page (spec #888): the day before and the day after,
 * written (dotted, as in the calendar) or not, under the body. Following one only opens its page; a date
 * with no Day still makes nothing by itself. A long date truncates with an
 * ellipsis, and on a narrow page each link is 44 px to a thumb (ADR 0064)
 * and the foot hides while the Day's What happened list is unfolded.
 */
export function JournalFoot({ date, today, written }: { date: DateStr; today: DateStr; written: ReadonlySet<string> }) {
  const { before, after } = dayFoot(date, today, written);
  return (
    // On a narrow page it steps aside while What happened is unfolded, so the text under the list keeps its room (#887).
    <nav aria-label="Day before and after" className="flex min-w-0 shrink-0 items-center justify-between gap-2 border-t px-2 py-1 cq-md:px-3 cq-max-md:group-has-[[data-day-list]:not([hidden])]/day:hidden">
      <FootLink day={before} today={today} side="before" />
      <FootLink day={after} today={today} side="after" />
    </nav>
  );
}

function FootLink({ day, today, side }: { day: FootDay; today: DateStr; side: "before" | "after" }) {
  const narrow = useNarrow();
  const name = `${side === "before" ? "Previous Day" : "Next Day"}, ${day.label}${day.written ? ", written" : ""}`;
  return (
    <Button asChild size={narrow ? "touch" : "sm"} variant="ghost" className={cn("max-w-1/2 min-w-0", !day.written && "text-muted-foreground")}>
      <Link to={journalHref(day.date, today)} aria-label={name}>
        {side === "before" && <ArrowLeft />}
        <span className="truncate">{day.label}</span>
        {/* Written, marked as the calendar marks it: not by colour alone. */}
        {day.written && <span aria-hidden className="bg-primary size-1 shrink-0 rounded-full" />}
        {side === "after" && <ArrowRight />}
      </Link>
    </Button>
  );
}

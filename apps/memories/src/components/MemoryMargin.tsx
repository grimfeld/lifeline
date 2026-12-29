import { Link } from "react-router";
import { dayPath, formatHuman, todayStr, useUnlinkedIn, type LinkIndex } from "@lifeline/core";
import { BacklinksSection, FootLink, MarginColumn, MarginFoot, MarginPart, MarginSheet, UnlinkedMentionsSection, UnlinkedNamesSection, useOpenLinkRef, type Margin } from "@lifeline/editor";
import { cn, useNarrow } from "@lifeline/ui";
import { CalendarDays } from "lucide-react";
import { beside } from "../domain/order";
import { memoryHref, type Memory } from "../domain/types";

/*
 * A Memory's margin and foot (CONTEXT.md "Margin", #932), on the frame a Day's
 * has (`@lifeline/editor`): its Links (the names not linked in its words, what
 * links to it, who names it unlinked) and its Day.
 */

const TABS = [
  { value: "links", label: "Links" },
  { value: "day", label: "Day" },
] as const;

/** What links to the Memory and the names it could link; following one runs `onFollow` (a Sheet closes). */
function MemoryLinks({ id, index, onFollow }: { id: string; index: LinkIndex; onFollow?: () => void }) {
  const open = useOpenLinkRef(index);
  const onOpen: typeof open = (ref, name) => {
    onFollow?.();
    open(ref, name);
  };
  return (
    <div className="grid min-w-0 content-start gap-4 text-sm">
      <UnlinkedNamesSection docId={id} index={index} />
      <BacklinksSection docId={id} index={index} onOpen={onOpen} />
      <UnlinkedMentionsSection docId={id} index={index} onOpen={onOpen} />
    </div>
  );
}

/** The Day of the Memory's date, one link; its heading in the Sheet for a screen reader alone, the tab naming it already. */
function MemoryDay({ date, sheet }: { date: string; sheet?: boolean }) {
  const narrow = useNarrow();
  const day = formatHuman(date);
  return (
    <section className="grid min-w-0 gap-1">
      <h2 className={sheet ? "sr-only" : "text-muted-foreground text-sm font-medium"}>Day</h2>
      <Link to={dayPath(date, todayStr())} aria-label={`Day, ${day}`} className={cn("hover:bg-accent flex min-w-0 items-center gap-2 rounded px-1.5 py-1 text-sm", sheet && narrow && "min-h-11")}>
        <CalendarDays className="text-muted-foreground size-4 shrink-0" />
        <span className="truncate">{day}</span>
      </Link>
    </section>
  );
}

/** At the desk, the margin's column beside the Memory: its Links, then its Day. */
export function MemoryAside({ memory, index, margin }: { memory: Memory; index: LinkIndex; margin: Margin }) {
  return (
    <MarginColumn columnRef={margin.columnRef}>
      <MemoryLinks id={memory.id} index={index} />
      <MemoryDay date={memory.date} />
    </MarginColumn>
  );
}

/** Below the desk's width, the button (in the Phone dock on a phone) opening the Memory's margin as the Journal's one Sheet. */
export function MemorySheetButton({ memory, index }: { memory: Memory; index: LinkIndex }) {
  const count = useUnlinkedIn(index, memory.id).length;
  return (
    <MarginSheet tabs={TABS} count={count}>
      {(close) => (
        <>
          <MarginPart value="links" label="Links">
            <MemoryLinks id={memory.id} index={index} onFollow={close} />
          </MarginPart>
          <MarginPart value="day" label="Day">
            <MemoryDay date={memory.date} sheet />
          </MarginPart>
        </>
      )}
    </MarginSheet>
  );
}

/**
 * The foot of a Memory's page, as a Day's: the Memory before it by date, its
 * Day, and the Memory after it (`beside`); at either end the missing one is
 * not shown. The date is read whole, in the middle; the titles truncate around it. On a narrow page each link is 44 px to a thumb.
 */
export function MemoryFoot({ memory, memories, className }: { memory: Memory; memories: readonly Memory[]; className?: string }) {
  const { before, after } = beside(memories, memory.id);
  const day = formatHuman(memory.date);
  return (
    <MarginFoot label="Day and Memories before and after" className={className}>
      <span className="flex min-w-0 flex-1">
        {before && (
          <FootLink to={memoryHref(before.id)} name={`Previous Memory, ${before.title}`} side="before">
            <span className="truncate">{before.title}</span>
          </FootLink>
        )}
      </span>
      <FootLink to={dayPath(memory.date, todayStr())} name={`Day, ${day}`} className="text-muted-foreground shrink-0">
        <CalendarDays />
        <span>{day}</span>
      </FootLink>
      <span className="flex min-w-0 flex-1 justify-end">
        {after && (
          <FootLink to={memoryHref(after.id)} name={`Next Memory, ${after.title}`} side="after">
            <span className="truncate">{after.title}</span>
          </FootLink>
        )}
      </span>
    </MarginFoot>
  );
}

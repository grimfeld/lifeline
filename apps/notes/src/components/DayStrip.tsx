import { useId, useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { Button } from "@lifeline/ui";
import { useDaylog, type DateStr } from "@lifeline/core";
import { DaylogList } from "@lifeline/editor";
import { wordCount } from "../domain/written";

/**
 * The strip under a Day's date (ADR 0144): **What happened**, folded, then
 * the Day's other small things beside it, in one wrapping row. Drawn by the
 * Journal's Day page in the editor's `banner`; keyed by the date, so it folds
 * again on each Day and a Day always opens on its words.
 */
export function DayStrip({ date, today, body }: { date: DateStr; today: DateStr; body: string }) {
  return (
    <div role="group" aria-label="The day" className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b px-3 py-1 cq-md:px-4">
      <WhatHappened date={date} ahead={date > today} />
      <Words body={body} />
    </div>
  );
}

/** How many words the Day holds, following what is typed. */
function Words({ body }: { body: string }) {
  const count = wordCount(body);
  return (
    <span className="text-muted-foreground py-1.5 text-xs tabular-nums">
      {count} {count === 1 ? "word" : "words"}
    </span>
  );
}

/**
 * The Day's Daylog, folded to its count. Unfolded, it takes a line of its own
 * at the foot of the strip (`order-last basis-full`), so the strip's other
 * items keep their place in the row above it.
 */
function WhatHappened({ date, ahead }: { date: DateStr; ahead: boolean }) {
  const items = useDaylog(date);
  const [open, setOpen] = useState(false);
  const listId = useId();
  if (items.length === 0) {
    return <span className="text-muted-foreground py-1.5 text-xs">{ahead ? "Nothing planned this day" : "Nothing recorded this day"}</span>;
  }
  return (
    <>
      {/* 28px on the desk; on a narrow page its hit area grows to the 44px a thumb needs (ADR 0064). */}
      <Button
        variant="ghost"
        size="sm"
        className="text-muted-foreground relative -ml-2 cq-max-md:after:absolute cq-max-md:after:-inset-2"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((o) => !o)}
      >
        {open ? <ChevronDown /> : <ChevronRight />}
        <span className="tabular-nums">
          {ahead ? "Planned" : "What happened"} · {items.length}
        </span>
      </Button>
      <div id={listId} hidden={!open} className="order-last max-h-64 min-w-0 basis-full overflow-y-auto pb-2">
        {open && <DaylogList items={items} compact />}
      </div>
    </>
  );
}

import { memo, useId, useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { Button, cn } from "@lifeline/ui";
import { appById, useDayMark, useDaylog, type DateStr } from "@lifeline/core";
import { DaylogList } from "@lifeline/editor";
import { dayWordCount } from "../domain/written";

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
      {date <= today && <DayMarkButton date={date} />}
      <Words body={body} />
    </div>
  );
}

/** How many words the Day holds, following what is typed. */
function Words({ body }: { body: string }) {
  const count = dayWordCount(body);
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
const WhatHappened = memo(function WhatHappened({ date, ahead }: { date: DateStr; ahead: boolean }) {
  const items = useDaylog(date);
  const [open, setOpen] = useState(false);
  const listId = useId();
  if (items.length === 0) {
    return <span className="text-muted-foreground py-1.5 text-xs">{ahead ? "Nothing planned this day" : "Nothing recorded this day"}</span>;
  }
  return (
    <>
      {/* 28px on the desk; on a narrow page its hit area grows past the 44px a thumb needs, and the unfolded list starts below it (ADR 0064). */}
      <Button
        variant="ghost"
        size="sm"
        className="text-muted-foreground relative -ml-2 cq-max-md:after:absolute cq-max-md:after:-inset-x-2 cq-max-md:after:-inset-y-2.5"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((o) => !o)}
      >
        {open ? <ChevronDown /> : <ChevronRight />}
        <span className="tabular-nums">
          {ahead ? "Planned" : "What happened"} · {items.length}
        </span>
      </Button>
      <div id={listId} hidden={!open} className="order-last max-h-64 min-w-0 basis-full overflow-y-auto pb-2 cq-max-md:mt-1.5 cq-max-md:[&_a]:min-h-11">
        {open && <DaylogList items={items} compact />}
      </div>
    </>
  );
});

/**
 * The Day's mark (ADR 0144): its Mood, in its name and colour, read through
 * the Daylog Contract since the Journal can't import the Mood App. Tapping it
 * opens that App's own dialog on the date; the Journal never writes a Mood.
 * Not offered on a day still ahead, nor when no App marks the date.
 */
const DayMarkButton = memo(function DayMarkButton({ date }: { date: DateStr }) {
  const mark = useDayMark(date);
  const [open, setOpen] = useState(false);
  if (!mark) return null;
  const Dialog = mark.open.dialog;
  return (
    <>
      {/* 28px on the desk; 44px to a thumb on a narrow page, as What happened (ADR 0064). */}
      <Button
        variant="ghost"
        size="sm"
        aria-haspopup="dialog"
        className={cn("relative min-w-0 cq-max-md:after:absolute cq-max-md:after:-inset-x-2 cq-max-md:after:-inset-y-2.5", !mark.color && "text-muted-foreground")}
        onClick={() => setOpen(true)}
      >
        {mark.color && <span data-mark-colour aria-hidden className="size-2.5 shrink-0 rounded-full" style={{ background: mark.color }} />}
        {/* A set mark reads as its value alone ("🙂 Good"): name the App to a screen reader. */}
        {mark.color && <span className="sr-only">{appById(mark.appId)?.title}: </span>}
        <span className="truncate">{mark.label}</span>
      </Button>
      {open && <Dialog open onOpenChange={setOpen} initial={mark.open.initial} />}
    </>
  );
});

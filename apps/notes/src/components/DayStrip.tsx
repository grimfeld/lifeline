import { memo, useEffect, useId, useRef, useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { Button, cn, useNarrow } from "@lifeline/ui";
import { appById, documentsOf, useDayMark, useDaylog, useLiveQuery, type DateStr } from "@lifeline/core";
import { DaylogList } from "@lifeline/editor";
import { DAILY } from "../domain/types";
import { dayWordCount } from "../domain/written";

/**
 * The strip under a Day's date (ADR 0144): **What happened**, folded, then
 * the Day's other small things beside it, in one wrapping row. Drawn by the
 * Journal's Day page in the editor's `banner`; keyed by the date, so it folds
 * again on each Day and a Day always opens on its words. On a date with no Day
 * it stands above "Nothing written", and makes nothing.
 */
export function DayStrip({ date, today, body }: { date: DateStr; today: DateStr; body: string }) {
  return (
    <div role="group" aria-label="The day" className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b px-3 py-1 cq-max-md:gap-y-4 cq-max-md:py-2 cq-md:px-4">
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
 * items keep their place in the row above it. In a narrow page it folds when
 * the text takes the focus, so the room is the writing's.
 */
const WhatHappened = memo(function WhatHappened({ date, ahead }: { date: DateStr; ahead: boolean }) {
  const items = useDaylog(date);
  const [open, setOpen] = useState(false);
  const listId = useId();
  const list = useRef<HTMLDivElement>(null);
  const narrow = useNarrow();
  // Every App's lines start empty. This read is asked for after all of theirs and the store answers in order, so once it is back they are too.
  const read = useLiveQuery(async () => (await documentsOf(DAILY), true), [], false);
  useEffect(() => {
    // The strip sits right above the text, in the editor's own column.
    const page = list.current?.parentElement?.parentElement;
    if (!open || !narrow || !page) return;
    // Under a pressed mouse it waits for the release: the text moving up there would put the caret elsewhere.
    let pressed = false;
    let writing = false;
    const onDown = () => (pressed = true);
    const onUp = () => {
      pressed = false;
      if (writing) setOpen(false);
    };
    const onFocus = (e: FocusEvent) => {
      if (!(e.target instanceof Element) || !e.target.matches(".cm-content, textarea")) return;
      writing = true;
      if (!pressed) setOpen(false);
    };
    page.addEventListener("mousedown", onDown, true);
    page.addEventListener("focusin", onFocus);
    window.addEventListener("mouseup", onUp);
    return () => {
      page.removeEventListener("mousedown", onDown, true);
      page.removeEventListener("focusin", onFocus);
      window.removeEventListener("mouseup", onUp);
    };
  }, [open, narrow]);
  if (items.length === 0) {
    // Until the store has been read every Day looks empty: the words hold their place, unseen.
    return <span className={cn("text-muted-foreground py-1.5 text-xs", !read && "invisible")}>{ahead ? "Nothing planned this day" : "Nothing recorded this day"}</span>;
  }
  return (
    <>
      {/* 28px on the desk; on a narrow page its hit area grows past the 44px a thumb needs, inside the strip's own padding so no neighbour covers it (ADR 0064). */}
      <Button
        variant="ghost"
        size="sm"
        className="text-muted-foreground relative -ml-2 cq-max-md:after:absolute cq-max-md:after:-inset-x-2 cq-max-md:after:-inset-y-2.5"
        aria-expanded={open}
        aria-controls={listId}
        onClick={(e) => {
          // Safari leaves the focus in the text when a button is tapped: take it, or the list would open over the writing.
          e.currentTarget.focus({ preventScroll: true });
          setOpen((o) => !o);
        }}
      >
        {open ? <ChevronDown /> : <ChevronRight />}
        <span className="tabular-nums">
          {ahead ? "Planned" : "What happened"} · {items.length}
        </span>
      </Button>
      {/* At most 16rem, less on a short screen (one line at 390px), so the text under it keeps room; the rest scrolls. */}
      <div ref={list} id={listId} data-day-list hidden={!open} className="order-last max-h-[clamp(2.75rem,50dvh-10rem,16rem)] min-w-0 basis-full overflow-y-auto pb-2 cq-max-md:[&_a]:min-h-11">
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

import { useEffect, useRef, useState } from "react";
import { cn, useNarrow } from "@lifeline/ui";
import { groupName, partName, type Pos } from "../domain";
import { screenStrip, type PagePart } from "../stage";
import { CoverArt, type StageEntry } from "./Stage";
import { attempt } from "./announce";

/**
 * The screen Player (CONTEXT.md, ADR 0140) for series and films: the poster on
 * a screen, and for a series the strip of the current Season's Episodes under
 * it (`screenStrip`). The screen is drawn for the eye (hidden from screen
 * readers); each Episode is a named button that does what a tap in the Parts
 * section does: marks it, unmarks it when it was marked on a day of its own,
 * or opens its Part dialog when Caught up to covers it. A film has no
 * Episodes. Nothing plays or slides: the screen is still.
 */
export function ScreenPlayer({ work }: { work: StageEntry }) {
  const [open, setOpen] = useState<Pos | null>(null);
  const narrow = useNarrow();
  const strip = screenStrip(work);
  const medium = work.run?.medium;
  const acts = work.parts;
  const season = strip.parts[0]?.pos.group ?? 0;
  const stripName = medium ? (season > 0 ? groupName(medium, season) : `${medium.parts[0]?.toUpperCase()}${medium.parts.slice(1)}`) : "";
  const row = useRef<HTMLOListElement>(null);
  const nextKey = strip.next ? `${strip.next.group}:${strip.next.number}` : "";

  // The strip opens on the next Episode, at once (no motion), without moving the page.
  useEffect(() => {
    const el = row.current;
    const next = el?.querySelector<HTMLElement>("[data-next]");
    if (el && next) el.scrollLeft = next.offsetLeft - el.offsetLeft - next.offsetWidth;
  }, [nextKey, work.id]);

  function press(p: PagePart) {
    if (!acts) return;
    if (p.caughtUp) return setOpen(p.pos);
    void attempt(() => (p.read ? acts.unmark(p.pos) : acts.mark(p.pos)));
  }

  return (
    <div data-player="screen" className="grid w-80 max-w-full gap-3 cq-md:w-96">
      <div aria-hidden="true" className="bg-screen ring-screen-bezel flex aspect-video w-full items-center justify-center overflow-hidden rounded-md p-2 shadow-lg ring-4">
        <CoverArt work={work} size="screen" />
      </div>
      {medium && strip.parts.length > 0 && (
        <div role="group" aria-label={stripName} className="bg-screen text-screen-foreground ring-screen-bezel flex min-w-0 items-center gap-2 rounded-md p-2 ring-4">
          <span aria-hidden="true" className="text-screen-muted-foreground shrink-0 text-xs">
            {stripName}
          </span>
          <ol ref={row} data-scroll-x="" className="flex min-w-0 flex-1 gap-1 overflow-x-auto">
            {strip.parts.map((p) => (
              <li key={`${p.pos.group}:${p.pos.number}`} className="shrink-0">
                <button
                  type="button"
                  data-next={p.next || undefined}
                  aria-haspopup={p.caughtUp ? "dialog" : undefined}
                  aria-label={`${partName(medium, p.pos)}, ${p.read ? "" : "not "}${medium.verb.toLowerCase()}`}
                  onClick={() => press(p)}
                  className={cn(
                    "focus-visible:ring-screen-foreground flex min-w-11 items-center justify-center rounded-sm border px-1.5 text-xs tabular-nums focus-visible:ring-2 focus-visible:outline-none",
                    narrow ? "min-h-11" : "min-h-7",
                    p.read ? "bg-screen-foreground text-screen border-screen-foreground" : "border-screen-muted-foreground hover:bg-screen-foreground/15",
                    p.next && "border-screen-foreground border-2 font-semibold",
                  )}
                >
                  {p.pos.number.toLocaleString("en")}
                </button>
              </li>
            ))}
          </ol>
        </div>
      )}
      {open && acts?.dialog(open, () => setOpen(null))}
    </div>
  );
}

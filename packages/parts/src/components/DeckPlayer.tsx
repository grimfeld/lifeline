import { useState } from "react";
import { cn, useNarrow } from "@lifeline/ui";
import { groupName, partName, samePos, type Pos } from "../domain";
import { deckTracks, type PagePart } from "../stage";
import { CoverArt, type StageEntry } from "./Stage";
import { attempt } from "./announce";

/**
 * The deck Player (CONTEXT.md, ADR 0140) for albums: a record on a turntable,
 * its cover the label, with the current Disc's Tracks beside it
 * (`deckTracks`). The deck is drawn for the eye (hidden from screen readers);
 * each Track is a named button that does what a tap in the Parts section
 * does: marks it, unmarks it when it was marked on a day of its own, or opens
 * its Part dialog when Caught up to covers it. The record turns only when
 * motion is allowed (`motion-safe:`); with reduced motion it is still, and
 * folding the player away hides it.
 */
export function DeckPlayer({ work }: { work: StageEntry }) {
  const [open, setOpen] = useState<Pos | null>(null);
  const narrow = useNarrow();
  const list = deckTracks(work);
  const run = work.run;
  const medium = run?.medium;
  const acts = work.parts;
  const disc = list.parts[0]?.pos.group ?? 0;
  const hasTracks = !!medium && list.parts.length > 0;

  function press(p: PagePart) {
    if (!acts) return;
    if (p.caughtUp) return setOpen(p.pos);
    void attempt(() => (p.read ? acts.unmark(p.pos) : acts.mark(p.pos)));
  }

  return (
    <div data-player="deck" className="bg-deck text-deck-foreground flex w-80 max-w-full items-center gap-3 rounded-lg p-3 shadow-lg cq-md:w-96 cq-md:gap-4 cq-md:p-4">
      <div aria-hidden="true" className={cn("bg-deck-platter relative aspect-square shrink-0 rounded-md shadow-md", hasTracks ? "w-2/5" : "mx-auto w-3/5")}>
        <div className="bg-deck-record absolute inset-2 flex items-center justify-center rounded-full motion-safe:animate-record-turn">
          {/* The grooves. */}
          <div className="border-deck-groove absolute inset-2 rounded-full border" />
          <div className="border-deck-groove absolute inset-4 rounded-full border" />
          <div className="relative size-2/5">
            <CoverArt work={work} size="label" />
          </div>
        </div>
        {/* The tone arm, resting on the record's edge. */}
        <div className="bg-deck-arm absolute top-2 right-2 h-3/5 w-1 rounded-full shadow-md" />
      </div>
      {medium && hasTracks && (
        <div role="group" aria-label={disc > 0 ? groupName(medium, disc) : `${medium.parts[0]?.toUpperCase()}${medium.parts.slice(1)}`} className="grid min-w-0 flex-1 gap-1">
          {disc > 0 && (
            <p aria-hidden="true" className="text-deck-muted-foreground truncate text-xs">
              {groupName(medium, disc)}
            </p>
          )}
          <ol className="grid gap-0.5">
            {list.parts.map((p) => {
              const name = run?.parts.find((part) => samePos({ group: part.group, number: part.number }, p.pos))?.name || `${medium.part} ${p.pos.number.toLocaleString("en")}`;
              return (
                <li key={`${p.pos.group}:${p.pos.number}`} className="min-w-0">
                  <button
                    type="button"
                    data-next={p.next || undefined}
                    aria-haspopup={p.caughtUp ? "dialog" : undefined}
                    aria-label={`${partName(medium, p.pos)}, ${p.read ? "" : "not "}${medium.verb.toLowerCase()}`}
                    onClick={() => press(p)}
                    className={cn(
                      "hover:bg-deck-foreground/10 focus-visible:ring-deck-foreground flex w-full min-w-0 items-center gap-2 rounded-md px-1 text-left text-xs focus-visible:ring-2 focus-visible:outline-none",
                      narrow ? "min-h-11" : "min-h-7",
                      p.next && "font-semibold",
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        "flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full border px-1 text-2xs tabular-nums",
                        p.read ? "bg-deck-foreground text-deck border-deck-foreground" : "border-deck-muted-foreground",
                        p.next && "border-deck-foreground border-2",
                      )}
                    >
                      {p.pos.number.toLocaleString("en")}
                    </span>
                    <span className="min-w-0 flex-1 truncate">{name}</span>
                  </button>
                </li>
              );
            })}
          </ol>
        </div>
      )}
      {open && acts?.dialog(open, () => setOpen(null))}
    </div>
  );
}

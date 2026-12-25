import { useState } from "react";
import { cn, useNarrow } from "@lifeline/ui";
import { Check } from "lucide-react";
import { partName, type Pos } from "../domain";
import { bookPage, type PagePart } from "../stage";
import { CoverArt, type StageEntry } from "./Stage";
import { attempt } from "./announce";

/**
 * The open-book Player (CONTEXT.md, ADR 0140) for books, comics and manga: the
 * cover on the left page, the next Part in large type on the right with the
 * Parts around it. Manga is the same book, opening from the right. The paper
 * is drawn for the eye (hidden from screen readers); each Part is a named
 * button that does what a tap in the Parts section does: marks it, unmarks it
 * when it was marked on a day of its own, or opens its Part dialog when
 * Caught up to covers it. Nothing turns: the book is still.
 */
export function BookPlayer({ work }: { work: StageEntry }) {
  const [open, setOpen] = useState<Pos | null>(null);
  const narrow = useNarrow();
  const page = bookPage(work);
  const medium = work.run?.medium;
  const acts = work.parts;
  const mirrored = work.type === "manga";

  function press(p: PagePart) {
    if (!acts) return;
    if (p.caughtUp) return setOpen(p.pos);
    void attempt(() => (p.read ? acts.unmark(p.pos) : acts.mark(p.pos)));
  }

  return (
    <div data-mirrored={mirrored || undefined} className={cn("bg-paper text-paper-foreground flex w-80 max-w-full rounded-lg shadow-lg cq-md:w-96", mirrored && "flex-row-reverse")}>
      <div aria-hidden="true" className="flex w-1/2 min-w-0 flex-col items-center gap-2 p-3 text-center cq-md:p-4">
        <CoverArt work={work} size="page" />
        <p className="line-clamp-3 w-full text-sm font-semibold">{work.title}</p>
        {work.maker && <p className="text-paper-muted-foreground w-full truncate text-xs">{work.maker}</p>}
      </div>
      {/* The spine: a fold in the paper. */}
      <div aria-hidden="true" className="bg-paper-foreground/15 w-px shrink-0" />
      <div className="flex w-1/2 min-w-0 flex-col gap-2 p-3 cq-md:p-4">
        {medium && page.next && (
          // The main button names the next Part: the large number is for the eye.
          <div aria-hidden="true" className="min-w-0">
            <p className="text-paper-muted-foreground text-xs">{medium.part}</p>
            <p className="truncate text-3xl font-semibold tabular-nums">{page.next.number.toLocaleString("en")}</p>
          </div>
        )}
        {medium && page.parts.length > 0 && (
          <ol className="grid gap-0.5">
            {page.parts.map((p) => {
              const name = partName(medium, p.pos);
              return (
                <li key={`${p.pos.group}:${p.pos.number}`} className="min-w-0">
                  <button
                    type="button"
                    aria-haspopup={p.caughtUp ? "dialog" : undefined}
                    aria-label={`${name}, ${p.read ? "" : "not "}${medium.verb.toLowerCase()}`}
                    onClick={() => press(p)}
                    className={cn(
                      "hover:bg-paper-foreground/10 focus-visible:ring-paper-foreground flex w-full min-w-0 items-center gap-1 rounded-md border border-transparent px-1.5 text-left text-xs tabular-nums focus-visible:ring-2 focus-visible:outline-none",
                      narrow ? "min-h-11" : "min-h-7",
                      p.read && "text-paper-muted-foreground",
                      p.next && "border-paper-foreground border-dashed font-semibold",
                    )}
                  >
                    <span className="min-w-0 flex-1 truncate">{name}</span>
                    {p.read && <Check aria-hidden="true" className="size-3.5 shrink-0" />}
                  </button>
                </li>
              );
            })}
          </ol>
        )}
      </div>
      {open && acts?.dialog(open, () => setOpen(null))}
    </div>
  );
}

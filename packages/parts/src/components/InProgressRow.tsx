import type { ReactNode } from "react";
import { useNarrow } from "@lifeline/ui";
import { progressLine, sinceLine, stageOrder } from "../stage";
import { MainActButton, type StageEntry } from "./Stage";

/**
 * What is in progress, at the top of an App's page (#810, spec #801): its works
 * latest started first (`stageOrder`, as the stage's strip), each drawn as its
 * medium's object (`object`, the App's own) inside the button that opens its Work
 * page ("Open <title>", as in the Gallery), then its title, maker and progress,
 * and one main button: the stage's own act (`MainActButton`), the next Part as
 * "+1" reads it, else the finish verb, finishing as the App's menu does, with no
 * finish sheet. The row scrolls sideways by itself when it doesn't fit; with
 * nothing in progress it is absent. The page decides when it shows.
 */
export function InProgressRow({ works, object, onOpen }: { works: StageEntry[]; object: (work: StageEntry) => ReactNode; onOpen: (work: StageEntry) => void }) {
  const size = useNarrow() ? "touch" : "sm";
  if (works.length === 0) return null;
  return (
    <section aria-label="In progress" className="grid min-w-0 gap-2">
      <h2 className="text-muted-foreground text-sm font-medium">In progress</h2>
      <div data-scroll-x className="overflow-x-auto">
        {/* pt-1, px-1: room for a focus ring, which the scroller would clip. */}
        <ul className="flex w-max min-w-full items-start gap-4 px-1 pt-1 pb-1">
          {stageOrder(works).map((w) => (
            <li key={w.id} data-in-progress={w.title} className="flex w-32 shrink-0 flex-col">
              <button type="button" aria-label={`Open ${w.title}`} onClick={() => onOpen(w)} className="focus-visible:ring-ring rounded-sm focus-visible:ring-2 focus-visible:outline-none">
                {object(w)}
              </button>
              <p title={w.title} className="mt-1 line-clamp-2 text-sm font-medium wrap-anywhere">
                {w.title}
              </p>
              {w.maker && <p className="text-muted-foreground line-clamp-1 text-xs wrap-anywhere">{w.maker}</p>}
              <p className="text-muted-foreground text-xs tabular-nums">{progressLine(w) ?? sinceLine(w)}</p>
              <div className="mt-2">
                <MainActButton work={w} size={size} place="plank" />
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

import { useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { partName, type Pos } from "../domain";
import type { PagePart } from "../stage";
import type { StageEntry } from "./Stage";
import { attempt } from "./announce";

/**
 * What a Part's button does in every Player, as a tap in the Parts section does:
 * marks it, unmarks it when it was marked on a day of its own, or opens its
 * Part dialog when Caught up to covers it. `button` gives a Part's button its
 * name ("Track 4, not heard", then `shownName` when the Player shows one) and
 * its press; `dialog` is the open Part dialog, for the Player to draw.
 */
export function usePartPress(work: StageEntry): { button: (p: PagePart, shownName?: string) => ButtonHTMLAttributes<HTMLButtonElement>; dialog: ReactNode } {
  const [open, setOpen] = useState<Pos | null>(null);
  const medium = work.run?.medium;
  const acts = work.parts;

  function press(p: PagePart) {
    if (!acts) return;
    if (p.caughtUp) return setOpen(p.pos);
    void attempt(() => (p.read ? acts.unmark(p.pos) : acts.mark(p.pos)));
  }

  return {
    button: (p, shownName) => ({
      type: "button" as const,
      "aria-haspopup": p.caughtUp ? ("dialog" as const) : undefined,
      "aria-label": medium ? [partName(medium, p.pos), `${p.read ? "" : "not "}${medium.verb.toLowerCase()}`, shownName].filter(Boolean).join(", ") : undefined,
      onClick: () => press(p),
    }),
    dialog: open && acts?.dialog(open, () => setOpen(null)),
  };
}

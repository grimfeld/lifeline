import { useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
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
 *
 * A mark can move the next Part to another Season or Disc, taking the pressed
 * button away. When it held the focus, the focus moves to the new next Part's
 * button (or the list's first), inside the same `[data-player]`.
 */
export function usePartPress(work: StageEntry): { button: (p: PagePart, shownName?: string) => ButtonHTMLAttributes<HTMLButtonElement>; dialog: ReactNode } {
  const [open, setOpen] = useState<Pos | null>(null);
  const medium = work.run?.medium;
  const acts = work.parts;
  const pressed = useRef<{ work: string; button: HTMLElement; player: Element | null } | null>(null);

  // After every draw: the mark reaches the Player through the store, at no set time.
  useLayoutEffect(() => {
    const was = pressed.current;
    if (!was || (was.work === work.id && was.button.isConnected)) return;
    pressed.current = null;
    if (was.work !== work.id || (document.activeElement && document.activeElement !== document.body)) return;
    (was.player?.querySelector<HTMLElement>("[data-next]") ?? was.player?.querySelector<HTMLElement>("ol button"))?.focus({ preventScroll: true });
  });

  function press(p: PagePart, button: HTMLElement) {
    if (!acts) return;
    if (p.caughtUp) return setOpen(p.pos);
    pressed.current = document.activeElement === button ? { work: work.id, button, player: button.closest("[data-player]") } : null;
    void attempt(() => (p.read ? acts.unmark(p.pos) : acts.mark(p.pos)));
  }

  return {
    button: (p, shownName) => ({
      type: "button" as const,
      "aria-haspopup": p.caughtUp ? ("dialog" as const) : undefined,
      "aria-label": medium ? [partName(medium, p.pos), `${p.read ? "" : "not "}${medium.verb.toLowerCase()}`, shownName].filter(Boolean).join(", ") : undefined,
      onClick: (e) => press(p, e.currentTarget),
      // Moving on by hand: the focus is no longer this hook's to restore.
      onBlur: (e) => {
        if (e.relatedTarget) pressed.current = null;
      },
    }),
    dialog: open && acts?.dialog(open, () => setOpen(null)),
  };
}

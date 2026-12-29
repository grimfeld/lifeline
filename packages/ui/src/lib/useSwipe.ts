import { useRef, type TouchEvent } from "react";

/** A swipe is a quick horizontal flick; anything slower is a long-press drag or a scroll (ADR 0021). */
const SWIPE_MS = 350;
const SWIPE_PX = 60;
/** How near a side of the screen a finger is the phone's own, going back or forward. */
const EDGE_PX = 24;

/** Where a finger means something else: a marked area, or text being written. */
const NO_SWIPE = "[data-no-swipe], input, textarea, select, [contenteditable]:not([contenteditable='false'])";

/**
 * What stops a swipe: `"all"` (the default) every place above, the screen's
 * edges, a page zoomed in, text being selected and touches from a portal; `"marked"` only a `data-no-swipe` area,
 * as the Calendar has always paged.
 */
export interface SwipeOptions {
  exclude?: "all" | "marked";
}

/** Whether a touch at `target`, `x` across the screen, may become a swipe on `area`. */
function maySwipe(target: Element, x: number, area: Element, exclude: "all" | "marked"): boolean {
  if (exclude === "marked") return !target.closest("[data-no-swipe]");
  // From the edge it is the phone's back or forward; zoomed in, it moves around the page.
  if (x < EDGE_PX || x > window.innerWidth - EDGE_PX || (window.visualViewport?.scale ?? 1) > 1.01) return false;
  // A Sheet or dialog drawn from inside `area` sends its touches through it (React portals).
  if (!area.contains(target) || target.closest(NO_SWIPE)) return false;
  for (let el: Element | null = target; el && el !== area; el = el.parentElement) {
    if (el.scrollWidth > el.clientWidth && /auto|scroll/.test(getComputedStyle(el).overflowX)) return false;
  }
  return true;
}

/**
 * Touch handlers paging what they are spread on: a swipe left is a step on
 * (1), right a step back (-1). It never starts in a `data-no-swipe` area, in
 * text being written, in anything that scrolls sideways or at the screen's
 * edge, and moving around a page zoomed in, selecting text
 * or pinching with two fingers is never one: only the finger put down alone,
 * lifted again, makes a swipe. With `{ exclude: "marked" }` only a
 * `data-no-swipe` area stops one; the thresholds and the one-finger rule hold.
 */
export function useSwipe(onSwipe: (by: -1 | 1) => void, enabled: boolean, { exclude = "all" }: SwipeOptions = {}) {
  const start = useRef<{ id: number; x: number; y: number; t: number } | null>(null);
  return {
    onTouchStart(e: TouchEvent) {
      const t = e.touches[0];
      start.current =
        enabled && t && e.touches.length === 1 && maySwipe(e.target as Element, t.clientX, e.currentTarget, exclude) ? { id: t.identifier, x: t.clientX, y: t.clientY, t: Date.now() } : null;
    },
    onTouchEnd(e: TouchEvent) {
      const s = start.current;
      start.current = null;
      if (!s) return;
      const t = Array.from(e.changedTouches).find((c) => c.identifier === s.id);
      if (!t || Date.now() - s.t > SWIPE_MS || (exclude === "all" && window.getSelection()?.isCollapsed === false)) return;
      const dx = t.clientX - s.x;
      const dy = t.clientY - s.y;
      if (Math.abs(dx) < SWIPE_PX || Math.abs(dx) < 1.5 * Math.abs(dy)) return;
      onSwipe(dx < 0 ? 1 : -1);
    },
  };
}

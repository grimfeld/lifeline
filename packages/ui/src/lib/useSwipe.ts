import { useRef, type TouchEvent } from "react";

/** A swipe is a quick horizontal flick; anything slower is a long-press drag or a scroll (ADR 0021). */
const SWIPE_MS = 350;
const SWIPE_PX = 60;

/** Where a finger means something else: a marked area, or text being written. */
const NO_SWIPE = "[data-no-swipe], input, textarea, select, [contenteditable]:not([contenteditable='false'])";

/** Whether a touch at `target` may become a swipe on `area`. */
function maySwipe(target: Element, area: Element): boolean {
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
 * text being written or in anything that scrolls sideways, and selecting text
 * or pinching with two fingers is never one: only the finger put down alone,
 * lifted again, makes a swipe.
 */
export function useSwipe(onSwipe: (by: -1 | 1) => void, enabled: boolean) {
  const start = useRef<{ id: number; x: number; y: number; t: number } | null>(null);
  return {
    onTouchStart(e: TouchEvent) {
      const t = e.touches[0];
      start.current =
        enabled && t && e.touches.length === 1 && maySwipe(e.target as Element, e.currentTarget) ? { id: t.identifier, x: t.clientX, y: t.clientY, t: Date.now() } : null;
    },
    onTouchEnd(e: TouchEvent) {
      const s = start.current;
      start.current = null;
      if (!s) return;
      const t = Array.from(e.changedTouches).find((c) => c.identifier === s.id);
      if (!t || Date.now() - s.t > SWIPE_MS || window.getSelection()?.isCollapsed === false) return;
      const dx = t.clientX - s.x;
      const dy = t.clientY - s.y;
      if (Math.abs(dx) < SWIPE_PX || Math.abs(dx) < 1.5 * Math.abs(dy)) return;
      onSwipe(dx < 0 ? 1 : -1);
    },
  };
}

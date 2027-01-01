import { useSyncExternalStore } from "react";
import { isCalendarKind, type CalendarKind } from "@lifeline/core";

/**
 * The kinds of item the general Calendar's Filter hides, kept on this device
 * like the view it opens on (`calendarOpening.ts`): they stay hidden after a
 * reload and in every place of the Calendar. Filter and the Calendar's
 * Settings read and change the same list, and each sees the other's change at
 * once. The Tag filter is not kept: it lasts the visit.
 */

const KEY = "lifeline:calendar-hidden-kinds";

const NONE: CalendarKind[] = [];

function read(): CalendarKind[] {
  try {
    const raw = localStorage.getItem(KEY);
    const list: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list.filter(isCalendarKind) : NONE;
  } catch {
    return NONE;
  }
}

/** Read once per change, so every reader holds the same array while nothing moved. */
let current: CalendarKind[] | undefined;
const listeners = new Set<() => void>();

/** The kinds hidden on this device. */
export function hiddenKinds(): CalendarKind[] {
  return (current ??= read());
}

/** Hide these kinds on this device (an empty list shows everything again). */
export function setHiddenKinds(kinds: readonly CalendarKind[]) {
  current = kinds.length ? [...kinds] : NONE;
  try {
    if (kinds.length) localStorage.setItem(KEY, JSON.stringify(current));
    else localStorage.removeItem(KEY);
  } catch {
    // Private mode or blocked storage: hidden for this visit only.
  }
  for (const l of listeners) l();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** The kinds hidden on this device, and how to change them: Filter's and Settings' switches. */
export function useHiddenKinds(): [CalendarKind[], (kinds: readonly CalendarKind[]) => void] {
  return [useSyncExternalStore(subscribe, hiddenKinds), setHiddenKinds];
}

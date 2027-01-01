import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { useInView } from "@lifeline/ui";

/**
 * The pad's amount (spec #948): whole cents, typed from the right, as a till
 * does. 1, 2, 5, 0 reads 12.50; `00` adds two zeros; `back` rubs out the last
 * digit. Shared by Money's Spend and, later, its Targets.
 */
export type PadDigit = "0" | "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9";
export type PadKey = PadDigit | "00" | "back";

/** Eight digits, 999 999.99: past it, a digit is ignored rather than cutting what was typed. */
export const PAD_MAX_CENTS = 99_999_999;

/** The amount after one key. */
export function pressPad(cents: number, key: PadKey): number {
  if (key === "back") return Math.floor(cents / 10);
  const next = key === "00" ? cents * 100 : cents * 10 + Number(key);
  return next > PAD_MAX_CENTS ? cents : next;
}

/** The pad's amount as state: `press` a key, `clear` after the amount is used. */
export function usePadAmount(): { cents: number; press: (key: PadKey) => void; clear: () => void } {
  const [cents, setCents] = useState(0);
  const press = useCallback((key: PadKey) => setCents((c) => pressPad(c, key)), []);
  const clear = useCallback(() => setCents(0), []);
  return { cents, press, clear };
}

/** What a key on the keyboard does to the pad: a digit, rub out (Backspace) or clear (Escape). */
export function padKeyOf(key: string): PadDigit | "back" | "clear" | undefined {
  if (/^[0-9]$/.test(key)) return key as PadDigit;
  if (key === "Backspace") return "back";
  if (key === "Escape") return "clear";
  return undefined;
}

/** What is open over a page and keeps the keyboard: a dialog (the palette, a Peek, a form), an alert or a menu. */
const OVER = '[role="dialog"], [role="alertdialog"], [role="menu"]';

/**
 * Whether a key, pressed with focus on its target, is the page's to take
 * rather than something else's: never with Ctrl, Alt or Cmd held (a Key
 * binding, the browser's), while typing in a field, with a dialog, menu or
 * the palette open, or with focus outside the Window `within` sits in (the
 * Hub's index, another Window).
 */
export function pageTakesKey(e: KeyboardEvent, within: Element | null): boolean {
  if (e.ctrlKey || e.altKey || e.metaKey || e.isComposing || e.defaultPrevented) return false;
  const doc = within?.ownerDocument ?? document;
  if (doc.querySelector(OVER)) return false;
  const target = e.target instanceof Element ? e.target : null;
  if (target && target !== doc.body) {
    if ((target as HTMLElement).isContentEditable || target.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]')) return false;
    const win = within?.closest("[data-window]");
    if (win && !win.contains(target)) return false;
  }
  return true;
}

/**
 * The keyboard works the pad, on the desk: digits key in, Backspace rubs
 * out, Escape clears (first: with nothing keyed in, it is left to the Hub;
 * `keyedIn` says whether anything is, where an amount of 0 can be, else it
 * is whether the amount is more than 0). Only
 * while `enabled`, the page is in the front Window and the key is the page's
 * (`pageTakesKey`); Enter is never taken, so it presses the focused button.
 */
export function usePadKeys(pad: { cents: number; keyedIn?: boolean; press: (key: PadKey) => void; clear: () => void }, { enabled, within }: { enabled: boolean; within: RefObject<Element | null> }) {
  const inView = useInView();
  const latest = useRef(pad);
  latest.current = pad;
  useEffect(() => {
    if (!enabled || !inView) return;
    const onKey = (e: KeyboardEvent) => {
      const k = padKeyOf(e.key);
      if (!k || !pageTakesKey(e, within.current)) return;
      if (k === "clear") {
        if (!(latest.current.keyedIn ?? latest.current.cents !== 0)) return;
        latest.current.clear();
      } else latest.current.press(k);
      e.preventDefault();
    };
    // Captured, so Escape clears the pad before the Hub (listening since before the page opened) takes it to leave full screen.
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [enabled, inView, within]);
}

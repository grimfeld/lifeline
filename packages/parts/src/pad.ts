import { useCallback, useState } from "react";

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

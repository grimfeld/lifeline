import { todayStr } from "@lifeline/core";

/**
 * A back-logged "when it happened" (a `datetime-local` value, local time) as
 * the ISO instant a Completion stores. null when the field is empty or not a
 * time — `new Date("")` is Invalid Date, and `toISOString` on it throws.
 */
export function occurredAtOf(input: string): string | null {
  if (!input.trim()) return null;
  const d = new Date(input);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** A stored instant as a Date and time field's value: local `YYYY-MM-DDTHH:MM`, "" when it isn't a time. */
export function momentValueOf(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${todayStr(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

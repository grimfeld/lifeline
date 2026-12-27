/**
 * A Date picker's value is the string the native date input gave — `YYYY-MM-DD`,
 * `""` for none — so nothing stored changes. The calendar wants a `Date`; these
 * convert between the two in local time (never UTC: `new Date("2026-10-20")`
 * is midnight in London, the evening before in New York).
 */

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/

/** The stored day as a local-midnight Date; undefined when empty or not a real day. */
function dateOfDay(value: string | undefined): Date | undefined {
  const m = value ? DAY.exec(value) : null
  if (!m) return undefined
  const [y, mo, d] = [Number(m[1]), Number(m[2]) - 1, Number(m[3])]
  const date = new Date(2000, 0, 1)
  date.setFullYear(y, mo, d)
  return date.getFullYear() === y && date.getMonth() === mo && date.getDate() === d ? date : undefined
}

/** A number as `width` digits, zeros in front: `pad(7)` is "07". */
const pad = (n: number, width = 2) => String(n).padStart(width, "0")

/** A picked Date as the stored string. */
function dayValueOf(date: Date): string {
  return `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/**
 * "Tue 20 Oct 2026" — the day in the browser's locale (or `locale`); "" for none.
 * `weekday: false` leaves the weekday out ("20 Oct 2026"), where room is short.
 */
function formatDateValue(value: string, locale?: string, { weekday = true }: { weekday?: boolean } = {}): string {
  const date = dateOfDay(value)
  if (!date) return ""
  return new Intl.DateTimeFormat(locale, { weekday: weekday ? "short" : undefined, day: "numeric", month: "short", year: "numeric" })
    .format(date)
    .replace(/,/g, "")
}

/**
 * The years the header's dropdown offers: from `startYear` (1900) to ten years
 * past today, widened to take in `min`, `max` and the value itself so neither a
 * bound nor what is stored is ever out of reach.
 */
function yearSpan(
  today: Date,
  { startYear = 1900, endYear, min, max, value }: { startYear?: number; endYear?: number; min?: string; max?: string; value?: string } = {},
): { from: number; to: number } {
  const years = [min, max, value].map((v) => dateOfDay(v)?.getFullYear()).filter((y): y is number => y !== undefined)
  return {
    from: Math.min(startYear, ...years),
    to: Math.max(endYear ?? today.getFullYear() + 10, ...years),
  }
}

/** Whether a day lies within `min`/`max` (both inclusive, either open). The strings sort as days do. */
function withinSpan(value: string, min: string | undefined, max: string | undefined): boolean {
  return (!min || value >= min) && (!max || value <= max)
}

export { pad, dateOfDay, dayValueOf, formatDateValue, yearSpan, withinSpan }

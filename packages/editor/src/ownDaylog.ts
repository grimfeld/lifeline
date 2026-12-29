import { parseBlockOptions } from "@lifeline/core";

/**
 * Whether a `daylog` block, by its body, is the plain one of the Day it sits
 * in (ADR 0144): naming no Apps, and no date or the Day's own. A Day's page
 * draws its Daylog under its date, so it leaves this block out rather than
 * draw it twice; a block naming another date or some Apps still draws. Never
 * true outside a Day (no `docDate`).
 */
export function isOwnDaylog(blockBody: string, docDate: string | null | undefined): boolean {
  if (!docDate) return false;
  const opts = parseBlockOptions(blockBody);
  if (opts.apps?.split(/[\s,]+/).some(Boolean)) return false;
  return !opts.date || opts.date === docDate;
}

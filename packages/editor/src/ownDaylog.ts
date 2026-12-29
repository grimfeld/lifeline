import { parseBlockOptions } from "@lifeline/core";

/** The Apps a `daylog` block's options name (`apps: tasks, mood`), or undefined when it has no `apps`. */
export function daylogApps(opts: Record<string, string>): string[] | undefined {
  return opts.apps ? opts.apps.split(/[\s,]+/).filter(Boolean) : undefined;
}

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
  if (daylogApps(opts)?.length) return false;
  return !opts.date || opts.date === docDate;
}

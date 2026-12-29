import { JOURNAL_HREF } from "./types";

/** The Journal's Types (ADR 0148): its first tab, the user's own Types. */
export const TYPES_HREF = `${JOURNAL_HREF}/t`;
/** The `?tab=` value of Types' second tab. */
export const TEMPLATES_TAB = "templates";

/** One of the Journal's Types, with its pages and Reports. */
export const typeHref = (type: string) => `${TYPES_HREF}/${type}`;

/** One Document written in the Journal: a person, a place, a Template. */
export const journalDocHref = (id: string) => `${JOURNAL_HREF}/d/${id}`;

/**
 * Types' Templates tab, or one type's Templates on it: `#templates-<type>` scrolls to that
 * type's section. Kept in step with `templatesPath` in `@lifeline/core`, which can't import it.
 */
export function templatesHref(type?: string): string {
  return `${TYPES_HREF}?tab=${TEMPLATES_TAB}${type ? `#templates-${type}` : ""}`;
}

/**
 * Where a Journal address leads now (ADR 0148): the old Templates page (`/app/journal/templates`,
 * its `#templates-<type>` kept) is Types' Templates tab, and the old Collections (`/app/journal/c`,
 * `/app/journal/c/:type`) are the Types. Any other address leads to itself.
 */
export function leadsTo(address: string): string {
  const [path, hash] = address.split("#", 2) as [string, string | undefined];
  if (path === `${JOURNAL_HREF}/templates`) return `${TYPES_HREF}?tab=${TEMPLATES_TAB}${hash ? `#${hash}` : ""}`;
  const collection = /^\/app\/journal\/c(?:\/([^/?#]+))?$/.exec(path);
  if (collection) return collection[1] ? typeHref(collection[1]) : TYPES_HREF;
  return address;
}

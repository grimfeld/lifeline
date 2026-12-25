/**
 * The drawn book's measures (#806), for the Library's Gallery: how thick its page
 * edges are, from the work's stored size. A drawing only: no Shelf, Parts or
 * Acquisition rule lives here.
 */

/** The reading media drawn as a book: the Document type, whose size unit differs (pages, issues, chapters). */
export type BookType = "book" | "comic" | "manga";

/** About how many pages one unit of each medium's size holds: a page, a comic's issue, a manga's chapter. */
const PAGES_PER_UNIT: Record<BookType, number> = { book: 1, comic: 24, manga: 20 };

/** The page edges of a work with no stored size, in px: about a 300-page book. */
export const STANDARD_THICKNESS = 7;
const THINNEST = 3;
const THICKEST = 14;

/**
 * The width of a book's page edges in px: thicker the longer it is (a px for
 * every 60 pages, from 2), between a thin 3 and a thick 14 so a long run still
 * fits its tile. No size (0, or not a count) gets the standard thickness.
 */
export function bookThickness(size: number, type: BookType): number {
  if (!Number.isFinite(size) || size <= 0) return STANDARD_THICKNESS;
  const pages = size * PAGES_PER_UNIT[type];
  return Math.min(THICKEST, Math.max(THINNEST, Math.round(2 + pages / 60)));
}

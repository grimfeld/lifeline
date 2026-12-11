/**
 * Where Knowledge's places are (a hand-written Module, ADR 0057; the Module id stays `languages`, ADR 0073):
 * Today at the Module's home, the Topics, and a Topic page with its sections. Paths only, so a Card, a
 * Command, a type's `href` and the old App screen's redirect all name the same places.
 */
const HOME = "/module/languages";

/** A Topic page's sections, in the order the switcher shows them; Practice is the page's own path. */
export const SECTIONS = ["practice", "kept", "decks", "puzzles", "settings"] as const;
export type Section = (typeof SECTIONS)[number];

/** The section a route segment names; Practice for none or one it does not know. */
export function sectionOf(segment: string | undefined): Section {
  return (SECTIONS as readonly string[]).includes(segment ?? "") ? (segment as Section) : "practice";
}

/** Search parameters a place is opened with: the Practice running (`practice`), the Puzzle being played (`puzzle`). */
export type PlaceQuery = Record<string, string>;

function withQuery(path: string, query: PlaceQuery | undefined): string {
  const q = new URLSearchParams(query).toString();
  return q ? `${path}?${q}` : path;
}

/** Today: Knowledge's home. `?practice=all` runs the practice of everything there. */
export function todayHref(query?: PlaceQuery): string {
  return withQuery(HOME, query);
}

/** The Topics page. */
export function topicsHref(): string {
  return `${HOME}/topics`;
}

/** A Topic page, at one of its sections (Practice when none). */
export function topicHref(id: string, section: Section = "practice", query?: PlaceQuery): string {
  const page = `${topicsHref()}/${encodeURIComponent(id)}`;
  return withQuery(section === "practice" ? page : `${page}/${section}`, query);
}

/** A practice of everything at once: on Today, as it is not one Topic's. */
export const PRACTISE_EVERYTHING = "all";

/** The old screen's tabs, by the section each became ("words" was Kept). */
const OLD_TABS: Record<string, Section> = { practice: "practice", words: "kept", decks: "decks", puzzles: "puzzles" };

/**
 * Where a link to the old App screen (`/app/languages?tab=…`) lands now: a tab
 * opens that section of the last opened Topic, and anything else, or a tab
 * with no Topic opened yet, Today. A practice of everything runs on Today;
 * any other practice (a Source's, a Puzzle's) and the Puzzle being played
 * carry over to the Topic.
 */
export function legacyHref(search: string, activeTopicId: string | undefined): string {
  const params = new URLSearchParams(search);
  const practice = params.get("practice");
  const puzzle = params.get("puzzle");
  if (practice === PRACTISE_EVERYTHING) return todayHref({ practice });
  const tab = OLD_TABS[params.get("tab") ?? ""] ?? (practice ? "practice" : undefined);
  if (!tab || !activeTopicId) return todayHref();
  if (tab === "practice" && practice) return topicHref(activeTopicId, tab, { practice });
  if (tab === "puzzles" && puzzle) return topicHref(activeTopicId, tab, { puzzle });
  return topicHref(activeTopicId, tab);
}

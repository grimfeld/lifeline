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

/** Search parameters a place is opened with: the Practice running (`practice`), the Puzzle being played (`puzzle`) and the place it was opened from (`from`). */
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

/**
 * A Puzzle opened by link: its Topic's Puzzles with `?puzzle=`, and `from`, the place it was opened
 * from (Today, a screen's Card), which Close goes back to.
 */
export function puzzleHref(topicId: string, puzzleId: string, from?: string): string {
  return topicHref(topicId, "puzzles", { puzzle: puzzleId, ...(from ? { [PUZZLE_FROM_PARAM]: from } : {}) });
}

/** The search parameter naming the place a Puzzle was opened from. */
export const PUZZLE_FROM_PARAM = "from";

/** The place a Puzzle was opened from, as the link carries it (unchecked: see `puzzleReturn`). */
export function puzzleFrom(params: URLSearchParams): string | null {
  return params.get(PUZZLE_FROM_PARAM);
}

/**
 * Where Close goes back to: the `?from=` place, if it resolves to a path of this app (never another site,
 * whatever the browser makes of backslashes and stray tabs); else null. `origin` is the app's own.
 */
export function puzzleReturn(from: string | null, origin: string = globalThis.location?.origin ?? "http://localhost"): string | null {
  if (!from || !from.startsWith("/") || /[\\\u0000-\u001f\u007f]/.test(from)) return null;
  if (!URL.canParse(from, origin)) return null;
  const url = new URL(from, origin);
  return url.origin === new URL(origin).origin ? url.pathname + url.search + url.hash : null;
}

/** The search parameter that opens a Practice by link. */
export const PRACTICE_PARAM = "practice";

/**
 * A Practice opened by link (`?practice=`): of everything (on Today, as it is
 * not one Topic's), of one Topic (a Today tile's Practise), or of what one
 * Source or one Puzzle gave (on its Topic page).
 */
export type PracticeLink = { kind: "all" } | { kind: "topic"; id: string } | { kind: "source"; id: string } | { kind: "puzzle"; id: string };

const PRACTISE_EVERYTHING = "all";
const KEYED = ["topic", "source", "puzzle"] as const;

/** The query that opens this Practice: `all`, or `<kind>:<id>`. */
export function practiceQuery(link: PracticeLink): PlaceQuery {
  return { [PRACTICE_PARAM]: link.kind === "all" ? PRACTISE_EVERYTHING : `${link.kind}:${link.id}` };
}

/** The Practice a `?practice=` value opens; null for none, or one it does not know. */
export function practiceOf(param: string | null): PracticeLink | null {
  if (param === PRACTISE_EVERYTHING) return { kind: "all" };
  const colon = param?.indexOf(":") ?? -1;
  if (!param || colon < 0) return null;
  const kind = KEYED.find((k) => k === param.slice(0, colon));
  const id = param.slice(colon + 1);
  return kind && id ? { kind, id } : null;
}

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
  const practice = params.get(PRACTICE_PARAM);
  const puzzle = params.get("puzzle");
  if (practice === PRACTISE_EVERYTHING) return todayHref(practiceQuery({ kind: "all" }));
  const tab = OLD_TABS[params.get("tab") ?? ""] ?? (practice ? "practice" : undefined);
  if (!tab || !activeTopicId) return todayHref();
  if (tab === "practice" && practice) return topicHref(activeTopicId, tab, { practice });
  if (tab === "puzzles" && puzzle) return topicHref(activeTopicId, tab, { puzzle });
  return topicHref(activeTopicId, tab);
}

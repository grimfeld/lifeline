import { createPartsKit } from "@lifeline/parts";
import { correctDay, normalize, patchWork } from "./data/repo";
import { finish, start } from "./domain/rules";
import type { Work } from "./domain/types";
import { workType } from "./domain/workTypes";
import { APP_ID, workHref } from "./constants";

/**
 * The Library's Parts (ADR 0074): a book's Chapters, a comic's Issues, a
 * manga's Chapters, and their Sections and Volumes — the Library's own two
 * types. The first one read starts the work exactly as Start does; the last
 * known one offers Done.
 */
export const libraryParts = createPartsKit<Work>({
  appId: APP_ID,
  appTitle: "Library",
  partType: "library_part",
  groupType: "library_group",
  mediumOf: (w) => workType(w.type)?.parts ?? null,
  normalize,
  patchWork: (w, patch) => patchWork(w, patch),
  start: (w) => patchWork(w, start()),
  finish: (w, today) => patchWork(w, finish(today)),
  correctFinished: (w, day) => correctDay(w, "finishedOn", day),
  href: (w) => workHref(w.id),
  order: 44,
});

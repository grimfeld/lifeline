import { useMemo } from "react";
import { documentsOf, useLiveQuery } from "@lifeline/core";
import { partsOnStage, type Group, type Part, type StageAdd, type StageEntry, type WaitingEntry } from "@lifeline/parts";
import { correctDay, normalize, patchWork, useAuthorIndex } from "./data/repo";
import { authorNamesOf, byline } from "./domain/authors";
import { finish, resume, start } from "./domain/rules";
import { WORK_TYPE_IDS, type Author, type Work } from "./domain/types";
import { workType } from "./domain/workTypes";
import { actOn, finishOn, WorkActionsMenu } from "./components/WorkActions";
import { AddWorkDialog } from "./components/AddWorkDialog";
import { libraryParts } from "./parts";
import { APP_ID } from "./constants";

/**
 * A Library work in progress as Culture's stage and its Work page take it (ADR 0140): its byline, its run, "+1" from the Parts kit and the Library's own finish and actions menu.
 * The menu needs every Library work (`shelf`, for its free slots); the Work page, which draws no menu, leaves it out.
 * A Nightstand plank's main button (#808) is this same entry's act. `all` may hold the work's own Parts only.
 */
export function stageEntryOf(w: Work, authors: Map<string, Author>, all: { parts: Part[]; groups: Group[] }, shelf?: Work[]): StageEntry {
  const def = workType(w.type);
  return {
    id: w.id,
    appId: APP_ID,
    type: w.type,
    title: w.title,
    maker: byline(authorNamesOf(w, authors)),
    year: w.year,
    startedOn: w.startedOn,
    coverUrl: w.coverUrl,
    cover: def.cover,
    doing: def.engagement.IN_PROGRESS,
    finishVerb: def.finishVerb,
    ...partsOnStage(libraryParts, w, all),
    // As the actions menu finishes it, Another day in its toast: a slotted work frees its slot.
    finish: finishOn(w, w.slot > 0 ? "Slot freed" : def.engagement.DONE),
    sheet: {
      done: def.engagement.DONE,
      liked: w.liked,
      rating: w.rating,
      review: w.body ?? "",
      finish: () => patchWork(w, finish()),
      // Back in progress, whether or not it has a started day: it was on the stage.
      undo: () => patchWork(w, resume()),
      patch: (p) => patchWork(w, p),
      // Moving the finish to another day is correcting its Finished day (ADR 0142), never finishing again.
      correct: (day) => correctDay(w, "finishedOn", day),
    },
    menu: (trigger) => shelf && <WorkActionsMenu item={w} all={shelf} trigger={trigger} />,
  };
}

/**
 * The Library's works in progress, as Culture's stage takes them (ADR 0140).
 * Undefined while the shelves load.
 */
export function useLibraryStage(): StageEntry[] | undefined {
  const rows = useLiveQuery(async () => (await Promise.all(WORK_TYPE_IDS.map((t) => documentsOf<Work>(t)))).flat().map(normalize), []);
  const authors = useAuthorIndex();
  const { parts, groups } = libraryParts.useAllParts();
  return useMemo(
    () =>
      rows
        ?.filter((w) => w.engagement === "IN_PROGRESS")
        .map((w) => stageEntryOf(w, authors, { parts, groups }, rows)),
    [rows, authors, parts, groups],
  );
}

/**
 * The player a Library Work page shows in place of the cover (ADR 0140): the
 * work as the stage takes it while it is in progress, null for any other work
 * (or none).
 */
export function useLibraryWorkPlayer(work: Work | undefined): StageEntry | null {
  const authors = useAuthorIndex();
  const { parts, groups } = libraryParts.useWorkParts(work?.id);
  return useMemo(() => (work?.engagement === "IN_PROGRESS" ? stageEntryOf(work, authors, { parts, groups }) : null), [work, authors, parts, groups]);
}

/**
 * The Library's works waiting to be started, for the empty stage to offer (ADR 0140) (a work holding a Nightstand slot says since when, so the stage puts it first):
 * each with the Library's own start, as its waiting Card starts it. Undefined while they load.
 */
export function useLibraryWaiting(): WaitingEntry[] | undefined {
  const rows = useLiveQuery(async () => (await Promise.all(WORK_TYPE_IDS.map((t) => documentsOf<Work>(t)))).flat().map(normalize), []);
  const authors = useAuthorIndex();
  return useMemo(
    () =>
      rows
        ?.filter((w) => w.engagement === "UNSTARTED")
        .map((w): WaitingEntry => {
          const def = workType(w.type);
          return {
            id: w.id,
            appId: APP_ID,
            type: w.type,
            title: w.title,
            maker: byline(authorNamesOf(w, authors)),
            coverUrl: w.coverUrl,
            cover: def.cover,
            addedOn: w.addedOn,
            slottedOn: w.slot > 0 ? w.slottedOn : "",
            startVerb: def.startVerb,
            start: actOn(w)(`${def.engagement.IN_PROGRESS}…`, start()),
          };
        }),
    [rows, authors],
  );
}

/** The Library's add, which the empty stage offers when nothing waits anywhere. */
export const libraryStageAdd: StageAdd = { label: "Add to Library", dialog: AddWorkDialog };

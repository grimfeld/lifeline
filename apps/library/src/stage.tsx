import { useMemo } from "react";
import { documentsOf, useLiveQuery } from "@lifeline/core";
import { partsOnStage, type StageAdd, type StageEntry, type WaitingEntry } from "@lifeline/parts";
import { normalize, patchWork, useAuthorIndex } from "./data/repo";
import { authorNamesOf, byline } from "./domain/authors";
import { finish, start, toggleDone } from "./domain/rules";
import { WORK_TYPE_IDS, type Work } from "./domain/types";
import { workType } from "./domain/workTypes";
import { actOn, WorkActionsMenu } from "./components/WorkActions";
import { AddWorkDialog } from "./components/AddWorkDialog";
import { libraryParts } from "./parts";
import { APP_ID } from "./constants";

/**
 * The Library's works in progress, as Culture's stage takes them (ADR 0140):
 * each with its byline, its run, "+1" from the Parts kit and the Library's own
 * finish and actions menu. Undefined while the shelves load.
 */
export function useLibraryStage(): StageEntry[] | undefined {
  const rows = useLiveQuery(async () => (await Promise.all(WORK_TYPE_IDS.map((t) => documentsOf<Work>(t)))).flat().map(normalize), []);
  const authors = useAuthorIndex();
  const { parts, groups } = libraryParts.useAllParts();
  return useMemo(
    () =>
      rows
        ?.filter((w) => w.engagement === "IN_PROGRESS")
        .map((w): StageEntry => {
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
            ...partsOnStage(libraryParts, w, { parts, groups }),
            // As the actions menu finishes it: a slotted work frees its slot.
            finish: actOn(w)(w.slot > 0 ? "Slot freed" : def.engagement.DONE, finish()),
            sheet: {
              done: def.engagement.DONE,
              liked: w.liked,
              rating: w.rating,
              review: w.body ?? "",
              finish: () => patchWork(w, finish()),
              // The Library's undo of Done, as the Done toggle runs it: back in progress with its started day; the freed slot stays free.
              undo: () => patchWork(w, toggleDone({ ...w, engagement: "DONE" })),
              patch: (p) => patchWork(w, p),
            },
            menu: (trigger) => <WorkActionsMenu item={w} all={rows} trigger={trigger} />,
          };
        }),
    [rows, authors, parts, groups],
  );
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

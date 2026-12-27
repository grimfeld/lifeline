import { useMemo } from "react";
import { documentsOf, useLiveQuery } from "@lifeline/core";
import { partsOnStage, type Group, type Part, type StageAdd, type StageEntry, type WaitingEntry } from "@lifeline/parts";
import { correctDay, normalize, patchWork } from "./data/repo";
import { finish, resume, start } from "./domain/rules";
import { WORK_TYPE_IDS, type Work } from "./domain/types";
import { workType } from "./domain/workTypes";
import { actOn, finishOn, WorkActionsMenu } from "./components/WorkActions";
import { AddWorkDialog } from "./components/AddWorkDialog";
import { discothequeParts } from "./parts";
import { APP_ID } from "./constants";

/** A Discotheque work in progress as Culture's stage and its Work page take it (ADR 0140): its run, "+1" from the Parts kit and the Discotheque's own finish and actions menu. */
export function stageEntryOf(w: Work, all: { parts: Part[]; groups: Group[] }): StageEntry {
  const def = workType(w.type);
  return {
    id: w.id,
    appId: APP_ID,
    type: w.type,
    title: w.title,
    maker: w.creator,
    year: w.year,
    startedOn: w.startedOn,
    coverUrl: w.coverUrl,
    cover: def.cover,
    doing: def.engagement.IN_PROGRESS,
    finishVerb: def.finishVerb,
    ...partsOnStage(discothequeParts, w, all),
    // As the actions menu finishes it, Another day in its toast.
    finish: finishOn(w, def.engagement.DONE),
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
    menu: (trigger) => <WorkActionsMenu item={w} trigger={trigger} />,
  };
}

/**
 * The Discotheque's works in progress, as Culture's stage takes them (ADR 0140).
 * Undefined while they load.
 */
export function useDiscothequeStage(): StageEntry[] | undefined {
  const rows = useLiveQuery(async () => (await Promise.all(WORK_TYPE_IDS.map((t) => documentsOf<Work>(t)))).flat().map(normalize), []);
  const { parts, groups } = discothequeParts.useAllParts();
  return useMemo(
    () =>
      rows
        ?.filter((w) => w.engagement === "IN_PROGRESS")
        .map((w) => stageEntryOf(w, { parts, groups })),
    [rows, parts, groups],
  );
}

/**
 * The player a Discotheque Work page shows in place of the cover (ADR 0140): the
 * work as the stage takes it while it is in progress, null for any other work (or none).
 */
export function useDiscothequeWorkPlayer(work: Work | undefined): StageEntry | null {
  const { parts, groups } = discothequeParts.useWorkParts(work?.id);
  return useMemo(() => (work?.engagement === "IN_PROGRESS" ? stageEntryOf(work, { parts, groups }) : null), [work, parts, groups]);
}

/**
 * The Discotheque's works waiting to be started, for the empty stage to offer (ADR 0140):
 * each with the Discotheque's own start, as its waiting Card starts it. Undefined while they load.
 */
export function useDiscothequeWaiting(): WaitingEntry[] | undefined {
  const rows = useLiveQuery(async () => (await Promise.all(WORK_TYPE_IDS.map((t) => documentsOf<Work>(t)))).flat().map(normalize), []);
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
            maker: w.creator,
            coverUrl: w.coverUrl,
            cover: def.cover,
            addedOn: w.addedOn,
            slottedOn: "",
            startVerb: def.startVerb,
            start: actOn(w)(`${def.engagement.IN_PROGRESS}…`, start()),
          };
        }),
    [rows],
  );
}

/** The Discotheque's add, which the empty stage offers when nothing waits anywhere. */
export const discothequeStageAdd: StageAdd = { label: "Add to Discotheque", dialog: AddWorkDialog };

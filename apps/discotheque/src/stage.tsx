import { useMemo } from "react";
import { documentsOf, useLiveQuery } from "@lifeline/core";
import { partsOnStage, type StageAdd, type StageEntry, type WaitingEntry } from "@lifeline/parts";
import { normalize, patchWork } from "./data/repo";
import { finish, start, toggleDone } from "./domain/rules";
import { WORK_TYPE_IDS, type Work } from "./domain/types";
import { workType } from "./domain/workTypes";
import { actOn, WorkActionsMenu } from "./components/WorkActions";
import { AddWorkDialog } from "./components/AddWorkDialog";
import { discothequeParts } from "./parts";
import { APP_ID } from "./constants";

/**
 * The Discotheque's works in progress, as Culture's stage takes them (ADR 0140):
 * each with its run, "+1" from the Parts kit and the Discotheque's own finish and actions menu. Undefined while they load.
 */
export function useDiscothequeStage(): StageEntry[] | undefined {
  const rows = useLiveQuery(async () => (await Promise.all(WORK_TYPE_IDS.map((t) => documentsOf<Work>(t)))).flat().map(normalize), []);
  const { parts, groups } = discothequeParts.useAllParts();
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
            maker: w.creator,
            year: w.year,
            startedOn: w.startedOn,
            coverUrl: w.coverUrl,
            cover: def.cover,
            doing: def.engagement.IN_PROGRESS,
            finishVerb: def.finishVerb,
            ...partsOnStage(discothequeParts, w, { parts, groups }),
            // As the actions menu finishes it.
            finish: actOn(w)(def.engagement.DONE, finish()),
            sheet: {
              done: def.engagement.DONE,
              liked: w.liked,
              rating: w.rating,
              review: w.body ?? "",
              finish: () => patchWork(w, finish()),
              // The App's undo of Done, as its Done toggle runs it: back in progress with its started day.
              undo: () => patchWork(w, toggleDone({ ...w, engagement: "DONE" })),
              patch: (p) => patchWork(w, p),
            },
            menu: (trigger) => <WorkActionsMenu item={w} trigger={trigger} />,
          };
        }),
    [rows, parts, groups],
  );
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

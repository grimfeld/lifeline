import { useMemo } from "react";
import { documentsOf, useLiveQuery } from "@lifeline/core";
import { toastWithUndo } from "@lifeline/ui";
import type { StageAdd, StageEntry, WaitingEntry } from "@lifeline/parts";
import { normalize, patchWork } from "./data/repo";
import { finish, resume, start } from "./domain/rules";
import { WORK_TYPE_IDS, type Work } from "./domain/types";
import { workType } from "./domain/workTypes";
import { actOn, finishOn, WorkActionsMenu } from "./components/WorkActions";
import { AddWorkDialog } from "./components/AddWorkDialog";
import { APP_ID } from "./constants";

/** An Arcade work in progress as its In progress row and its Work page take it (ADR 0140): a game has no Parts, so the Arcade's own finish and actions menu. Culture's stage swaps in its own finish (`onStage`). */
export function stageEntryOf(w: Work): StageEntry {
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
    // A game has no Parts: its main button is its finish.
    run: null,
    readNext: async () => {},
    // As the actions menu finishes it, Another day in its toast (the In progress row, the Work page).
    finish: finishOn(w, def.engagement.DONE),
    menu: (trigger) => <WorkActionsMenu item={w} trigger={trigger} />,
  };
}

/**
 * A game as Culture's stage takes it: finishing there is one tap, and its
 * toast keeps Undo, back to Playing with its started day, and no Another day.
 */
function onStage(entry: StageEntry, w: Work): StageEntry {
  const def = workType(w.type);
  return {
    ...entry,
    finish: () => {
      void patchWork(w, finish());
      toastWithUndo(def.engagement.DONE, () => patchWork(w, resume()));
    },
  };
}

/**
 * The Arcade's works in progress, as Culture's stage takes them (ADR 0140):
 * a game has no Parts, so each comes with the Arcade's own finish and actions menu. Undefined while they load.
 * A game opens no finish sheet: its toast carries Undo, back to Playing with its started day.
 */
export function useArcadeStage(): StageEntry[] | undefined {
  const rows = useLiveQuery(async () => (await Promise.all(WORK_TYPE_IDS.map((t) => documentsOf<Work>(t)))).flat().map(normalize), []);

  return useMemo(
    () => rows?.filter((w) => w.engagement === "IN_PROGRESS").map((w) => onStage(stageEntryOf(w), w)),
    [rows],
  );
}

/**
 * The player an Arcade Work page shows in place of the cover (ADR 0140): the
 * game as the stage takes it while it is in progress, null for any other game (or none).
 */
export function useArcadeWorkPlayer(work: Work | undefined): StageEntry | null {
  return useMemo(() => (work?.engagement === "IN_PROGRESS" ? stageEntryOf(work) : null), [work]);
}

/**
 * The Arcade's works waiting to be started, for the empty stage to offer (ADR 0140):
 * each with the Arcade's own start, as its waiting Card starts it. Undefined while they load.
 */
export function useArcadeWaiting(): WaitingEntry[] | undefined {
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

/** The Arcade's add, which the empty stage offers when nothing waits anywhere. */
export const arcadeStageAdd: StageAdd = { label: "Add to Arcade", dialog: AddWorkDialog };

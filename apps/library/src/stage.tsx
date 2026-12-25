import { useMemo } from "react";
import { documentsOf, useLiveQuery } from "@lifeline/core";
import { partsOnStage, type StageEntry } from "@lifeline/parts";
import { normalize, useAuthorIndex } from "./data/repo";
import { authorNamesOf, byline } from "./domain/authors";
import { finish } from "./domain/rules";
import { WORK_TYPE_IDS, type Work } from "./domain/types";
import { workType } from "./domain/workTypes";
import { actOn, WorkActionsMenu } from "./components/WorkActions";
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
  const all = libraryParts.useAllParts();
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
            ...partsOnStage(libraryParts, w, all),
            // As the actions menu finishes it: a slotted work frees its slot.
            finish: actOn(w)(w.slot > 0 ? "Slot freed" : def.engagement.DONE, finish()),
            menu: (trigger) => <WorkActionsMenu item={w} all={rows} trigger={trigger} />,
          };
        }),
    [rows, authors, all],
  );
}

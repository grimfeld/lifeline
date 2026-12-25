import { useMemo } from "react";
import { DrawnSleeve, InProgressRow, partsByWork } from "@lifeline/parts";
import type { Work } from "../domain/types";
import { discothequeParts } from "../parts";
import { stageEntryOf } from "../stage";

/**
 * The Discotheque's albums in progress at the top of its page (#810): the shared row
 * (`InProgressRow`), each a sleeve with its record further out (`DrawnSleeve`)
 * and the stage's own main button (`stageEntryOf`, so the two can't drift apart).
 * `works` are the page's albums in progress, already filtered.
 */
export function InProgress({ works, onOpen }: { works: Work[]; onOpen: (id: string) => void }) {
  // The same shared read the tiles take (`useTileRuns`): one for the page.
  const { parts, groups } = discothequeParts.useAllParts();
  const partsOf = useMemo(() => partsByWork(parts, groups), [parts, groups]);
  const entries = useMemo(() => works.map((w) => stageEntryOf(w, partsOf.get(w.id) ?? { parts: [], groups: [] })), [works, partsOf]);
  return (
    <InProgressRow
      works={entries}
      object={(e) => <DrawnSleeve title={e.title} coverUrl={e.coverUrl} out />}
      onOpen={(e) => onOpen(e.id)}
    />
  );
}

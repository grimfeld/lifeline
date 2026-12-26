import { useMemo } from "react";
import { DrawnPoster, InProgressRow, partsByWork, type TileRun } from "@lifeline/parts";
import type { Work } from "../domain/types";
import { cinemaParts } from "../parts";
import { stageEntryOf } from "../stage";

/**
 * The Cinema's works in progress at the top of its page (#810): the shared row
 * (`InProgressRow`), each work a lit poster with its strip (`runs`, the page's
 * one read of Parts) and the stage's own main button (`stageEntryOf`, so the two
 * can't drift apart). `works` are the page's works in progress, already filtered.
 */
export function InProgress({ works, runs, onOpen }: { works: Work[]; runs: Map<string, TileRun>; onOpen: (id: string) => void }) {
  // The same shared read the tiles' runs take: one for the page.
  const { parts, groups } = cinemaParts.useAllParts();
  const partsOf = useMemo(() => partsByWork(parts, groups), [parts, groups]);
  const entries = useMemo(() => works.map((w) => stageEntryOf(w, partsOf.get(w.id) ?? { parts: [], groups: [] })), [works, partsOf]);
  return (
    <InProgressRow
      works={entries}
      object={(e) => <DrawnPoster title={e.title} coverUrl={e.coverUrl} strip={runs.get(e.id)?.strip} />}
      onOpen={(e) => onOpen(e.id)}
    />
  );
}

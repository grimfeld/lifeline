import { DrawnCase, InProgressRow } from "@lifeline/parts";
import type { Work } from "../domain/types";
import { stageEntryOf } from "../stage";

/**
 * The Arcade's games in progress at the top of its page (#814): the shared row
 * (`InProgressRow`), each a game case (`DrawnCase`) and the stage's own main
 * button (`stageEntryOf`, so the two can't drift apart). `works` are the page's
 * games in progress, already filtered.
 */
export function InProgress({ works, onOpen }: { works: Work[]; onOpen: (id: string) => void }) {
  return (
    <InProgressRow
      works={works.map(stageEntryOf)}
      object={(e) => <DrawnCase title={e.title} coverUrl={e.coverUrl} />}
      onOpen={(e) => onOpen(e.id)}
    />
  );
}

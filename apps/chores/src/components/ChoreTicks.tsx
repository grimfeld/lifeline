import { useState } from "react";
import { formatHuman, type DateStr } from "@lifeline/core";
import { WorkDayField } from "@lifeline/parts";
import { Button, Tip, toastWithUndo, useNarrow } from "@lifeline/ui";
import { X } from "lucide-react";
import { moveChoreTick, removeChoreTick, restoreChoreTick } from "../data/repo";
import type { Completion } from "../domain/types";

/** How many ticks show before **Show more**, and how many more each press shows. */
const PAGE = 10;

/**
 * The days a Chore was done, in its Peek (ADR 0142), newest first, 10 at a
 * time with **Show more**. Each day is the shared `WorkDayField` (required:
 * no Clear), which moves its tick through `moveChoreTick`; a refusal shows
 * under the day and the stored day stays. Each tick can be removed, with
 * **Undo** in its toast. A Chore never done shows no list.
 */
export function ChoreTicks({ choreId, choreTitle, ticks }: { choreId: string; choreTitle: string; ticks: Completion[] }) {
  const [shown, setShown] = useState(PAGE);
  if (ticks.length === 0) return null;
  return (
    <section className="grid gap-2" aria-label="Days done">
      <h3 className="text-muted-foreground text-sm font-medium">Done</h3>
      <ul className="grid gap-1">
        {ticks.slice(0, shown).map((t) => (
          <TickRow key={t.id} choreId={choreId} choreTitle={choreTitle} day={t.doneOn} />
        ))}
      </ul>
      {ticks.length > shown && (
        <Button size="sm" variant="ghost" className="justify-self-start" onClick={() => setShown((n) => n + PAGE)}>
          Show more ({ticks.length - shown} left)
        </Button>
      )}
    </section>
  );
}

function TickRow({ choreId, choreTitle, day }: { choreId: string; choreTitle: string; day: DateStr }) {
  const narrow = useNarrow();
  const remove = async () => {
    const gone = await removeChoreTick(choreId, day);
    toastWithUndo(`${choreTitle}: the tick of ${formatHuman(day)} removed`, () => restoreChoreTick(gone));
  };
  return (
    <li className="flex min-w-0 items-start gap-2">
      <div className="min-w-0 flex-1">
        <WorkDayField label="Done" required value={day} onCorrect={(to) => moveChoreTick(choreId, day, to)} />
      </div>
      <Tip label={`Remove the tick of ${formatHuman(day)}`}>
        <Button variant="ghost" size={narrow ? "touch" : "icon"} className="shrink-0" onClick={() => void remove()}>
          <X />
        </Button>
      </Tip>
    </li>
  );
}

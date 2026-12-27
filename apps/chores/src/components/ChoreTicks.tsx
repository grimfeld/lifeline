import { useEffect, useRef, useState } from "react";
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
 * **Undo** in its toast; focus then goes to the next row's remove button, else
 * the previous row's, else `onEmptied` (the Peek's Mark done). A Chore never
 * done shows no list.
 */
export function ChoreTicks({ choreId, choreTitle, ticks, onEmptied }: { choreId: string; choreTitle: string; ticks: Completion[]; onEmptied?: () => void }) {
  const [shown, setShown] = useState(PAGE);
  const list = useRef<HTMLUListElement>(null);
  // A removal in flight: the tick going, and the row whose remove button takes focus once it has gone (null: none left).
  const pending = useRef<{ gone: string; next: string | null } | null>(null);
  useEffect(() => {
    const p = pending.current;
    if (!p || ticks.some((t) => t.id === p.gone)) return;
    pending.current = null;
    const next = p.next && list.current?.querySelector<HTMLElement>(`[data-tick="${p.next}"]`);
    if (next) next.focus();
    else if (ticks.length === 0) onEmptied?.();
  }, [ticks, onEmptied]);
  if (ticks.length === 0) return null;
  const rows = ticks.slice(0, shown);
  const removing = (i: number) => {
    pending.current = { gone: rows[i]!.id, next: (rows[i + 1] ?? rows[i - 1])?.id ?? null };
  };
  return (
    <section className="grid gap-2" aria-label="Days done">
      <h3 className="text-muted-foreground text-sm font-medium">Done</h3>
      <ul ref={list} className="grid gap-1">
        {rows.map((t, i) => (
          <TickRow key={t.id} id={t.id} choreId={choreId} choreTitle={choreTitle} day={t.doneOn} onRemoving={() => removing(i)} onRefused={() => (pending.current = null)} />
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

function TickRow({
  id,
  choreId,
  choreTitle,
  day,
  onRemoving,
  onRefused,
}: {
  id: string;
  choreId: string;
  choreTitle: string;
  day: DateStr;
  onRemoving: () => void;
  onRefused: () => void;
}) {
  const narrow = useNarrow();
  const remove = async () => {
    onRemoving();
    let gone;
    try {
      gone = await removeChoreTick(choreId, day);
    } catch (e) {
      onRefused();
      throw e;
    }
    toastWithUndo(`${choreTitle}: the tick of ${formatHuman(day)} removed`, () => restoreChoreTick(gone));
  };
  return (
    <li className="flex min-w-0 items-start gap-2">
      <div className="min-w-0 flex-1">
        <WorkDayField label="Done" required value={day} onCorrect={(to) => moveChoreTick(choreId, day, to)} />
      </div>
      <Tip label={`Remove the tick of ${formatHuman(day)}`}>
        <Button variant="ghost" size={narrow ? "touch" : "icon"} className="shrink-0" data-tick={id} onClick={() => void remove()}>
          <X />
        </Button>
      </Tip>
    </li>
  );
}

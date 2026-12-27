import { useState } from "react";
import { formatHuman, todayStr, type DateStr } from "@lifeline/core";
import { Button, DatePicker, Field, Tip, toastWithUndo, useNarrow } from "@lifeline/ui";
import { X } from "lucide-react";
import { moveChoreTick, removeChoreTick, restoreChoreTick } from "../data/repo";
import type { Completion } from "../domain/types";

/** How many ticks show before **Show more**, and how many more each press shows. */
const PAGE = 10;

/**
 * The days a Chore was done, in its Peek (ADR 0142), newest first, 10 at a
 * time with **Show more**. Each day opens the kit's calendar (days after
 * today disabled) and moves its tick through `moveChoreTick`; a refusal shows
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
  // A refusal holds only while the day it judged is still the one stored.
  const [refusal, setRefusal] = useState<{ message: string; day: DateStr } | null>(null);
  const error = refusal?.day === day ? refusal.message : "";
  const move = async (to: DateStr) => {
    try {
      await moveChoreTick(choreId, day, to);
      setRefusal(null);
    } catch (e) {
      setRefusal({ message: (e as Error).message, day });
    }
  };
  const remove = async () => {
    const gone = await removeChoreTick(choreId, day);
    toastWithUndo(`${choreTitle}: the tick of ${formatHuman(day)} removed`, () => restoreChoreTick(gone));
  };
  return (
    <li className="flex min-w-0 items-start gap-2">
      <Field label="Done" hideLabel error={error && <span role="alert">{error}</span>} className="min-w-0 flex-1 gap-1">
        <DatePicker aria-label="Done" value={day} required weekday={!narrow} max={todayStr()} onChange={(to) => void move(to)} />
      </Field>
      <Tip label={`Remove the tick of ${formatHuman(day)}`}>
        <Button variant="ghost" size={narrow ? "touch" : "icon"} className="shrink-0" onClick={() => void remove()}>
          <X />
        </Button>
      </Tip>
    </li>
  );
}

import { useEffect, useId, useRef, useState, type RefObject } from "react";
import { cn, toast, toastWithUndo } from "@lifeline/ui";
import { todayStr } from "@lifeline/core";
import { formatCents } from "@lifeline/app-ledger";
import { addSpend, deleteSpend, useSpendAgain, type SpendAgainEntry } from "@lifeline/app-pocket";

/** The most a full screen shows; a Window shows three and a phone two (spec #949), by the container's width. */
const MOST = 5;

/**
 * Which entries a container shows: the first two always (a phone's 400 px),
 * the third from 40rem (a 1000 px Window's content is about 790 px), the
 * fourth and fifth from 64rem (full screen's is about 1230 px).
 */
const SHOWN_FROM = ["", "", "hidden cq-sm:flex", "hidden cq-lg:flex", "hidden cq-lg:flex"];

/** A tap waiting for the list to catch up with the Spend it recorded, to put focus on what comes next. */
interface Pending {
  key: string;
  index: number;
  times: number;
}

/**
 * Spend again on Money's Spend page (spec #949): the most repeated labelled
 * Spends, worked out by Pocket (`useSpendAgain`; ADR 0100), each one tap to
 * record its latest amount for today in the running Allowance of its name.
 * Its toast (a polite live region) says what is left, with Undo, as a Spend
 * keyed on the pad does. Nothing to list, and it is not there.
 *
 * After a tap, focus stays on the entry tapped, to spend it again, wherever
 * it moved to; when it dropped off (its Allowance can't cover it any more),
 * it goes to the entry now in its place, else the last one, else
 * `fallbackFocus` (the pad's amount) once the list is gone.
 */
export function SpendAgain({ fallbackFocus, className }: { fallbackFocus: RefObject<HTMLElement | null>; className?: string }) {
  const entries = useSpendAgain().slice(0, MOST);
  const headingId = useId();
  const saving = useRef(false);
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  const [pending, setPending] = useState<Pending | undefined>();

  useEffect(() => {
    if (!pending) return;
    const same = entries.find((e) => e.key === pending.key);
    // The list hasn't read the new Spend yet: wait for it.
    if (same && same.times <= pending.times) return;
    setPending(undefined);
    if (same) return buttons.current.get(same.key)?.focus();
    const shown = entries.map((e) => buttons.current.get(e.key)).filter((b): b is HTMLButtonElement => !!b && visible(b));
    (shown[pending.index] ?? shown[shown.length - 1] ?? fallbackFocus.current)?.focus();
  }, [entries, pending, fallbackFocus]);

  const spendAgain = async (e: SpendAgainEntry, index: number) => {
    if (saving.current) return;
    saving.current = true;
    try {
      const id = await addSpend({ allowanceId: e.allowance.id, amount: e.amount, date: todayStr(), label: e.label });
      setPending({ key: e.key, index, times: e.times });
      toastWithUndo(`${e.label}, ${e.allowance.name}: ${formatCents(e.left - e.amount)} left`, () => deleteSpend(id));
    } catch {
      toast.error(`${e.label} wasn't spent again: it wasn't saved. Tap it to try again.`);
    } finally {
      saving.current = false;
    }
  };

  if (entries.length === 0) return null;
  return (
    <section data-spend-again aria-labelledby={headingId} className={cn("grid min-w-0 gap-2", className)}>
      <h2 id={headingId} className="text-muted-foreground text-sm font-medium">
        Spend again
      </h2>
      {/* Each entry at least 10rem wide, as many to a line as fit; an amount wider than that widens its entry rather than wrap or be cut. */}
      <ul className="flex min-w-0 flex-wrap gap-2">
        {entries.map((e, i) => (
          <li key={e.key} className={cn("flex grow basis-40", SHOWN_FROM[i])}>
            <button
              type="button"
              data-spend-again-entry
              ref={(b) => {
                if (b) buttons.current.set(e.key, b);
                else buttons.current.delete(e.key);
              }}
              onClick={() => void spendAgain(e, i)}
              className="hover:bg-accent focus-visible:ring-ring/(--focus-share) grid min-h-11 w-full content-center gap-0.5 rounded-lg border px-3 py-1.5 text-left outline-none focus-visible:ring-[3px]"
            >
              <span className="flex min-w-0 flex-wrap items-baseline gap-x-2">
                <span className="min-w-0 grow font-medium">{e.label}</span>
                <span data-spend-again-amount className="font-amount font-semibold whitespace-nowrap tabular-nums">{formatCents(e.amount)}</span>
              </span>
              <span className="text-muted-foreground min-w-0 text-sm">{e.allowance.name}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Shown on this screen: an entry its container's width hides is not where focus goes. jsdom draws nothing, so there every entry counts. */
function visible(el: HTMLElement): boolean {
  return typeof el.checkVisibility === "function" ? el.checkVisibility() : true;
}

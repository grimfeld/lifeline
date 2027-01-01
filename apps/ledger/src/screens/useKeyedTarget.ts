import { useCallback, useMemo, useRef, useState } from "react";
import { toast } from "@lifeline/ui";
import { pressPad, type PadKey } from "@lifeline/parts";
import type { Allocation, LedgerCategory, MonthStr } from "../domain/types";
import { formatMonth, targetFor, type KeyedTarget } from "../domain/derive";
import { formatCents } from "../domain/money";
import { setAllocation } from "../data/repo";

/**
 * The Target being keyed in on Targets' pad (spec #951): the Category chosen,
 * and what is keyed in for it in the month shown, or nothing yet (`cents`
 * null, not 0: a keyed 0 is a Target of zero). `live` is what `budgetRows`
 * reads so the Category's bar and what is left move before anything is
 * saved; `padCents` is what the pad shows, the keyed amount or else the
 * Target the Category has. A digit starts a fresh amount; rubbing out with
 * nothing keyed in edits the Target shown.
 *
 * `put` keys a whole amount in at once (Spent, Average), unsaved like the rest.
 *
 * `set` writes the month's Allocation override, `usual` removes it (back to
 * the standing Target); each says so in a toast and resolves true, or says
 * it failed and keeps what was keyed in. Choosing another Category starts
 * over, as does choosing none (`choose(undefined)`, a phone's Cancel);
 * choosing the chosen one again keeps what is keyed in. The page calls
 * `clear` when it changes month.
 *
 * `{ cents: keyedCents, keyedIn, press, clear }` is the shape `usePadKeys`
 * works, for the keyboard.
 */
export function useKeyedTarget({ month, categories, allocations }: { month: MonthStr; categories: LedgerCategory[]; allocations: Allocation[] }) {
  const [chosenId, setChosenId] = useState<string | undefined>();
  const [draft, setDraft] = useState<{ categoryId: string; month: MonthStr; cents: number } | null>(null);
  const saving = useRef(false);

  const chosen = categories.find((c) => c.id === chosenId && c.kind === "expense");
  const cents = chosen && draft && draft.categoryId === chosen.id && draft.month === month ? draft.cents : null;
  const target = chosen ? targetFor(chosen, allocations, month) : 0;
  const chosenKey = chosen?.id;
  // One object while the amount stands, so what reads it (the rows' sums) works once per key pressed.
  const live = useMemo<KeyedTarget | undefined>(() => (chosenKey && cents !== null ? { categoryId: chosenKey, amount: cents } : undefined), [chosenKey, cents]);
  const hasOverride = !!chosen && allocations.some((a) => a.categoryId === chosen.id && a.month === month);

  const choose = useCallback(
    (id: string | undefined) => {
      setChosenId(id);
      if (id !== chosenId) setDraft(null);
    },
    [chosenId],
  );
  const clear = useCallback(() => setDraft(null), []);

  const press = (key: PadKey) => {
    if (!chosen) return;
    const from = cents ?? (key === "back" ? target : 0);
    setDraft({ categoryId: chosen.id, month, cents: pressPad(from, key) });
  };

  const put = (amount: number) => {
    if (chosen) setDraft({ categoryId: chosen.id, month, cents: amount });
  };

  async function save(amount: number | null, done: string): Promise<boolean> {
    if (!chosen || saving.current) return false;
    saving.current = true;
    try {
      await setAllocation(chosen.id, month, amount, allocations);
      setDraft(null);
      toast.success(done);
      return true;
    } catch {
      toast.error(`${chosen.title}: the Target wasn't set. What you keyed in is still there: try again.`);
      return false;
    } finally {
      saving.current = false;
    }
  }

  const set = async (): Promise<boolean> => {
    if (!chosen || cents === null) return false;
    // The standing Target, with no override to replace: nothing to write.
    if (cents === chosen.target && !hasOverride) {
      setDraft(null);
      toast.success(`${chosen.title}: ${formatCents(cents)}, its usual Target`);
      return true;
    }
    return save(cents, `${chosen.title}: ${formatCents(cents)} for ${formatMonth(month)} only`);
  };

  const usual = async (): Promise<boolean> => {
    if (!chosen) return false;
    if (!hasOverride) {
      setDraft(null);
      return true;
    }
    return save(null, `${chosen.title}: back to its usual ${formatCents(chosen.target)}`);
  };

  return { chosen, target, hasOverride, cents, keyedCents: cents ?? 0, keyedIn: cents !== null, padCents: cents ?? target, live, choose, press, put, clear, set, usual };
}

export type KeyedTargetState = ReturnType<typeof useKeyedTarget>;

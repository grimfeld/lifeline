import { useMemo } from "react";
import { todayStr } from "@lifeline/core";
import { runningAllowances, type RunningAllowance } from "./domain/derive";
import { spendAgain, type SpendAgainEntry } from "./domain/spendAgain";
import { useAllowances, useSpends } from "./data/repo";

/**
 * The Allowances running today, soonest to end first, each with what is left,
 * what was given, the days left and how much that is a day: what Money's
 * Spend page lists (spec #948; ADR 0100: the shell reads Pocket, no App
 * imports another). Worked out when read, live as the Documents change.
 */
export function useRunningAllowances(): RunningAllowance[] {
  const allowances = useAllowances();
  const spends = useSpends();
  const today = todayStr();
  return useMemo(() => runningAllowances(allowances, spends, today), [allowances, spends, today]);
}

/**
 * Spend again (spec #949): the most repeated labelled Spends, each with its
 * latest amount and the running Allowance it would go into, most repeated
 * first; Money's Spend page shows the first few. Worked out when read.
 */
export function useSpendAgain(): SpendAgainEntry[] {
  const allowances = useAllowances();
  const spends = useSpends();
  const today = todayStr();
  return useMemo(() => spendAgain(allowances, spends, today), [allowances, spends, today]);
}

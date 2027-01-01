import { useMemo } from "react";
import { todayStr } from "@lifeline/core";
import { runningAllowances, type RunningAllowance } from "./domain/derive";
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

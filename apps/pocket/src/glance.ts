import { useMemo } from "react";
import { todayStr, type DateStr } from "@lifeline/core";
import { allowanceRows } from "./domain/derive";
import type { Allowance, Spend } from "./domain/types";
import { useAllowances, useSpends } from "./data/repo";

/** What Pocket says at a glance, in cents, for a Module to show (ADR 0100: the shell reads it, no App imports another). */
export interface PocketGlance {
  /** What is left across the Allowances running today (negative when overspent); undefined when none is running. */
  left: number | undefined;
}

/** The glance, worked out from Pocket's own derivations; nothing is stored. */
export function pocketGlanceOf(allowances: Allowance[], spends: Spend[], today: DateStr): PocketGlance {
  const running = allowanceRows(allowances, spends, today).filter((r) => r.bucket === "current");
  return { left: running.length ? running.reduce((s, r) => s + r.left, 0) : undefined };
}

/** Pocket's glance figures, worked out when read and live as its Documents change. */
export function usePocketGlance(): PocketGlance {
  const allowances = useAllowances();
  const spends = useSpends();
  const today = todayStr();
  return useMemo(() => pocketGlanceOf(allowances, spends, today), [allowances, spends, today]);
}

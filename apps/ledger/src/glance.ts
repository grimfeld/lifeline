import { useMemo } from "react";
import { todayStr } from "@lifeline/core";
import { budgetUsed, netWorth, thisMonth } from "./domain/derive";
import { useAccounts, useAllocations, useCategories, useTransactions } from "./data/repo";

/** What the Ledger says at a glance, in cents, for a Module to show (ADR 0100: the shell reads it, no App imports another). */
export interface LedgerGlance {
  /** Every open Account's balance, summed (the Balances Card's figure); undefined with no open Account yet. */
  netWorth: number | undefined;
  /** This month's spending, the uncategorized too, against the sum of its Targets (0 with none), as the Budget totals it. */
  budget: { spent: number; target: number };
}

/** The Ledger's glance figures, worked out when read from its own derivations; nothing is stored. */
export function useLedgerGlance(): LedgerGlance {
  const accounts = useAccounts();
  const categories = useCategories();
  const allocations = useAllocations();
  const transactions = useTransactions();
  const month = thisMonth(todayStr());
  return useMemo(() => {
    const open = accounts.filter((a) => !a.archived);
    return {
      netWorth: open.length ? netWorth(open, transactions) : undefined,
      budget: budgetUsed(categories, allocations, transactions, month),
    };
  }, [accounts, categories, allocations, transactions, month]);
}

import { useMemo } from "react";
import { addDays, todayStr, type DateStr } from "@lifeline/core";
import { budgetUsed, isUncategorized, netWorth, netWorthOver, thisMonth } from "./domain/derive";
import { openDues } from "./domain/recur";
import { monthlyTotals } from "./domain/report";
import type { Allocation, CategorizeRule, LedgerAccount, LedgerCategory, Series, Transaction } from "./domain/types";
import { useAccounts, useAllocations, useCategories, useCategorizeRules, useSeries, useTransactions } from "./data/repo";

/** What the Ledger says at a glance, in cents, for a Module to show (ADR 0100: the shell reads it, no App imports another). */
export interface LedgerGlance {
  /** Every open Account's balance up to today, summed (the trend's last point); undefined with no open Account yet. */
  netWorth: number | undefined;
  /** Net worth at the end of each of the last `TREND_DAYS` days, today last; undefined with no open Account yet. */
  netWorthTrend: { date: DateStr; cents: number }[] | undefined;
  /** This month's spending, the uncategorized too, against the sum of its Targets (0 with none), as the Budget totals it. */
  budget: { spent: number; target: number };
  /** Every Transaction, and how many of them the user has not classified yet (the Register's quick filter). */
  transactions: { count: number; uncategorized: number };
  /** How many Accounts are open (not archived). */
  accounts: number;
  /** The first open Due's day (an overdue one first, as the Dues list reads); undefined when nothing is due. */
  nextDue: DateStr | undefined;
  /** How many Categorize rules the user made, the vetoes too. */
  rules: number;
  /** This month's spending, as Reports totals it. */
  spent: number;
}

/** What the glance is read from: the Ledger's own lists, as its repo hands them out. */
export interface LedgerGlanceInput {
  accounts: LedgerAccount[];
  categories: LedgerCategory[];
  allocations: Allocation[];
  transactions: Transaction[];
  rules: CategorizeRule[];
  series: Series[];
}

/** How many days net worth's trend covers, today included. */
export const TREND_DAYS = 30;

/** The glance, worked out from the Ledger's own derivations; nothing is stored. */
export function ledgerGlanceOf(input: LedgerGlanceInput, today: DateStr): LedgerGlance {
  const { accounts, categories, allocations, transactions, rules, series } = input;
  const month = thisMonth(today);
  const open = accounts.filter((a) => !a.archived);
  const days = Array.from({ length: TREND_DAYS }, (_, i) => addDays(today, i - TREND_DAYS + 1));
  return {
    netWorth: open.length ? netWorth(open, transactions, today) : undefined,
    netWorthTrend: open.length ? netWorthOver(open, transactions, days).map((cents, i) => ({ date: days[i]!, cents })) : undefined,
    budget: budgetUsed(categories, allocations, transactions, month),
    transactions: { count: transactions.length, uncategorized: transactions.filter(isUncategorized).length },
    accounts: open.length,
    nextDue: openDues(series, today)[0]?.date,
    rules: rules.length,
    spent: monthlyTotals(transactions, [month])[0]?.spent ?? 0,
  };
}

/** The Ledger's glance figures, worked out when read and live as its Documents change. */
export function useLedgerGlance(): LedgerGlance {
  const accounts = useAccounts();
  const categories = useCategories();
  const allocations = useAllocations();
  const transactions = useTransactions();
  const rules = useCategorizeRules();
  const series = useSeries(transactions);
  const today = todayStr();
  return useMemo(
    () => ledgerGlanceOf({ accounts, categories, allocations, transactions, rules, series }, today),
    [accounts, categories, allocations, transactions, rules, series, today],
  );
}

/**
 * How many Transactions wait in Categorize (spec #950): every uncategorized
 * expense and income, the skipped ones too. Live, and lighter than the
 * whole glance: a Module shows it beside its place wherever it is drawn.
 */
export function useWaitingCount(): number {
  const transactions = useTransactions();
  return useMemo(() => transactions.filter(isUncategorized).length, [transactions]);
}

import { describe, expect, it } from "vitest";
import { ledgerGlanceOf } from "./glance";
import type { CategorizeRule, LedgerAccount, LedgerCategory, Series, Transaction } from "./domain/types";

const TODAY = "2026-03-10";

function tx(partial: Partial<Transaction>): Transaction {
  return { id: Math.random().toString(36).slice(2), type: "ledger_transaction", title: "", kind: "expense", date: TODAY, amount: 0, accountId: "", fromAccountId: "", toAccountId: "", categoryId: "", payee: "", note: "", importId: "", ...partial } as unknown as Transaction;
}
const account = (id: string, openingBalance = 0, archived = false) => ({ id, type: "ledger_account", title: id, flavor: "checking", openingBalance, archived }) as unknown as LedgerAccount;
const category = (id: string, target = 0) => ({ id, type: "ledger_category", title: id, kind: "expense", group: "", target, accumulating: false }) as unknown as LedgerCategory;
const rule = (match: string, never = false) => ({ id: match, type: "ledger_rule", match, mode: "contains", never, categoryId: "", kind: "expense" }) as unknown as CategorizeRule;
function series(partial: Partial<Series> = {}): Series {
  return { key: "expense/landlord", payee: "Landlord", kind: "expense", cadence: "monthly", period: 30, amount: 90_000, spread: 0, accountId: "", categoryId: "", occurrences: [], firstDate: "2026-01-01", lastDate: "2026-03-01", anchorDay: 1, anchorMonth: 3, dormant: false, overrideId: "", muted: false, skipped: [], ...partial };
}
const empty = { accounts: [], categories: [], allocations: [], transactions: [], rules: [], series: [] };

describe("ledgerGlanceOf", () => {
  it("counts the Transactions and how many of them are uncategorized", () => {
    const g = ledgerGlanceOf({ ...empty, transactions: [tx({ categoryId: "food" }), tx({}), tx({ kind: "income" }), tx({ kind: "transfer" })] }, TODAY);
    expect(g.transactions).toEqual({ count: 4, uncategorized: 2 });
  });

  it("counts the Accounts that are not archived, and has no net worth without one", () => {
    expect(ledgerGlanceOf({ ...empty, accounts: [account("a", 100), account("b", 50), account("old", 900, true)] }, TODAY)).toMatchObject({ accounts: 2, netWorth: 150 });
    expect(ledgerGlanceOf({ ...empty, accounts: [account("old", 900, true)] }, TODAY)).toMatchObject({ accounts: 0, netWorth: undefined });
  });

  it("has net worth over the last 30 days, a point a day ending today, and none without an open Account", () => {
    const g = ledgerGlanceOf({ ...empty, accounts: [account("a", 10_000), account("old", 900, true)], transactions: [tx({ kind: "income", accountId: "a", amount: 500, date: "2026-02-01" }), tx({ accountId: "a", amount: 2_000, date: "2026-03-01" }), tx({ accountId: "a", amount: 100, date: TODAY })] }, TODAY);
    expect(g.netWorthTrend).toHaveLength(30);
    expect(g.netWorthTrend?.[0]).toEqual({ date: "2026-02-09", cents: 10_500 });
    expect(g.netWorthTrend?.find((p) => p.date === "2026-03-01")?.cents).toBe(8_500);
    expect(g.netWorthTrend?.at(-1)).toEqual({ date: TODAY, cents: 8_400 });
    expect(g.netWorthTrend?.at(-1)?.cents).toBe(g.netWorth);
    expect(ledgerGlanceOf({ ...empty, accounts: [account("old", 900, true)] }, TODAY).netWorthTrend).toBeUndefined();
  });

  it("leaves a Transaction dated after today out of net worth, so it agrees with its trend", () => {
    const g = ledgerGlanceOf({ ...empty, accounts: [account("a", 10_000)], transactions: [tx({ accountId: "a", amount: 2_000 }), tx({ accountId: "a", amount: 700, date: "2026-03-11" })] }, TODAY);
    expect(g.netWorth).toBe(8_000);
    expect(g.netWorthTrend?.at(-1)?.cents).toBe(g.netWorth);
  });

  it("counts every rule of the user's own, the vetoes too", () => {
    expect(ledgerGlanceOf({ ...empty, rules: [rule("Shop"), rule("PayPal", true)] }, TODAY).rules).toBe(2);
  });

  it("finds the next due day: the first open Due, an overdue one first", () => {
    expect(ledgerGlanceOf({ ...empty, series: [series(), series({ key: "x", anchorDay: 20, lastDate: "2026-02-20" })] }, TODAY).nextDue).toBe("2026-03-20");
    expect(ledgerGlanceOf({ ...empty, series: [series({ lastDate: "2026-02-01" })] }, TODAY).nextDue).toBe("2026-03-01");
  });

  it("has no next due day when nothing is due: no series, or only muted and dormant ones", () => {
    expect(ledgerGlanceOf(empty, TODAY).nextDue).toBeUndefined();
    expect(ledgerGlanceOf({ ...empty, series: [series({ muted: true }), series({ key: "d", dormant: true })] }, TODAY).nextDue).toBeUndefined();
  });

  it("is this month's spending, as Reports totals it: expenses only, this month only", () => {
    const g = ledgerGlanceOf({ ...empty, categories: [category("food", 10_000)], transactions: [tx({ amount: 1_200, categoryId: "food" }), tx({ amount: 300 }), tx({ amount: 5_000, date: "2026-02-28" }), tx({ kind: "income", amount: 90_000 })] }, TODAY);
    expect(g.spent).toBe(1_500);
    expect(g.budget).toEqual({ spent: 1_500, target: 10_000 });
  });
});

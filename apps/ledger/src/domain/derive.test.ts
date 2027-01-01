import { describe, expect, it } from "vitest";
import type { Allocation, LedgerAccount, LedgerCategory, Transaction } from "./types";
import { averageSpent, balanceOf, budgetRows, budgetUsed, monthAdd, monthName, netWorth, netWorthOver, payeeIndex, spentByCategory, targetFor, totalOver, transferCounterparts, uncategorizedSpent } from "./derive";

function tx(partial: Partial<Transaction>): Transaction {
  return {
    id: partial.id ?? Math.random().toString(36).slice(2),
    type: "ledger_transaction",
    title: "",
    tags: [],
    folder: "",
    createdAt: "2026-01-01",
    updatedAt: "",
    deleted: false,
    kind: "expense",
    date: "2026-03-10",
    amount: 0,
    accountId: "",
    fromAccountId: "",
    toAccountId: "",
    categoryId: "",
    payee: "",
    note: "",
    importId: "",
    ...partial,
  } as unknown as Transaction;
}

function account(id: string, openingBalance = 0, archived = false): LedgerAccount {
  return { id, type: "ledger_account", title: id, tags: [], folder: "", createdAt: "2026-01-01", updatedAt: "", deleted: false, flavor: "checking", openingBalance, archived, importMapping: null } as unknown as LedgerAccount;
}

function category(id: string, partial: Partial<LedgerCategory> = {}): LedgerCategory {
  return { id, type: "ledger_category", title: id, tags: [], folder: "", createdAt: "2026-01-01", updatedAt: "", deleted: false, kind: "expense", group: "", target: 0, accumulating: false, ...partial } as unknown as LedgerCategory;
}

describe("balanceOf", () => {
  it("sums opening + effects; transfers read from both sides", () => {
    const a = account("a", 10_000);
    const b = account("b", 0);
    const ts = [
      tx({ kind: "expense", accountId: "a", amount: 2_000 }),
      tx({ kind: "income", accountId: "a", amount: 5_000 }),
      tx({ kind: "transfer", fromAccountId: "a", toAccountId: "b", amount: 3_000 }),
      tx({ kind: "adjustment", accountId: "a", amount: -500 }),
    ];
    expect(balanceOf(a, ts)).toBe(10_000 - 2_000 + 5_000 - 3_000 - 500);
    expect(balanceOf(b, ts)).toBe(3_000);
  });

  it("cuts off at a day and leaves archived accounts out of net worth", () => {
    const a = account("a", 0);
    const z = account("z", 99_999, true);
    const ts = [tx({ kind: "income", accountId: "a", amount: 100, date: "2026-03-01" }), tx({ kind: "income", accountId: "a", amount: 100, date: "2026-04-01" })];
    expect(balanceOf(a, ts, "2026-03-31")).toBe(100);
    expect(netWorth([a, z], ts)).toBe(200);
  });
});

describe("netWorthOver", () => {
  it("is netWorth on each of the days, transfers, adjustments and archived Accounts included, in one pass", () => {
    const accounts = [account("a", 10_000), account("b", -2_000), account("z", 50_000, true)];
    // Out of order on purpose: the pass sorts them itself.
    const ts = [
      tx({ kind: "income", accountId: "a", amount: 5_000, date: "2026-03-05" }),
      tx({ kind: "expense", accountId: "a", amount: 1_200, date: "2026-02-20" }),
      tx({ kind: "transfer", fromAccountId: "a", toAccountId: "b", amount: 3_000, date: "2026-03-01" }),
      tx({ kind: "transfer", fromAccountId: "z", toAccountId: "a", amount: 4_000, date: "2026-03-03" }),
      tx({ kind: "adjustment", accountId: "b", amount: -250, date: "2026-03-03" }),
      tx({ kind: "expense", accountId: "z", amount: 700, date: "2026-03-04" }),
      tx({ kind: "expense", accountId: "a", amount: 900, date: "2026-03-10" }),
    ];
    const days = ["2026-02-01", "2026-02-20", "2026-03-01", "2026-03-02", "2026-03-03", "2026-03-05", "2026-03-09", "2026-03-10", "2026-04-01"];
    expect(netWorthOver(accounts, ts, days)).toEqual(days.map((d) => netWorth(accounts, ts, d)));
    // Known values, worked by hand: before anything, the opening balances of the open Accounts; at the end, every movement.
    expect(netWorthOver(accounts, ts, ["2026-01-01", "2026-04-01"])).toEqual([8_000, 8_000 - 1_200 + 4_000 - 250 + 5_000 - 900]);
  });

  it("answers days given out of order, or twice, each in its place", () => {
    const accounts = [account("a", 1_000)];
    const ts = [tx({ kind: "income", accountId: "a", amount: 500, date: "2026-03-05" }), tx({ accountId: "a", amount: 200, date: "2026-03-01" })];
    const days = ["2026-03-05", "2026-02-01", "2026-03-05", "2026-03-01"];
    expect(netWorthOver(accounts, ts, days)).toEqual(days.map((d) => netWorth(accounts, ts, d)));
    expect(netWorthOver(accounts, ts, days)).toEqual([1_300, 1_000, 1_300, 800]);
  });

  it("has nothing to say for no days, and is the opening balances with no Transactions", () => {
    expect(netWorthOver([account("a", 100)], [], [])).toEqual([]);
    expect(netWorthOver([account("a", 100)], [], ["2026-03-01", "2026-03-02"])).toEqual([100, 100]);
  });
});

describe("budget", () => {
  it("spent groups by category, uncategorized collects the inbox", () => {
    const ts = [
      tx({ categoryId: "food", amount: 1_000 }),
      tx({ categoryId: "food", amount: 500 }),
      tx({ categoryId: "", amount: 700 }),
      tx({ kind: "transfer", amount: 9_999, fromAccountId: "a", toAccountId: "b" }),
      tx({ kind: "adjustment", accountId: "a", amount: -9_999 }),
    ];
    expect(spentByCategory(ts, "2026-03").get("food")).toBe(1_500);
    expect(uncategorizedSpent(ts, "2026-03")).toBe(700);
  });

  it("override beats the standing target for its month only", () => {
    const c = category("food", { target: 40_000 });
    const allocations = [{ id: "x", categoryId: "food", month: "2026-12", amount: 60_000 } as Allocation];
    expect(targetFor(c, allocations, "2026-03")).toBe(40_000);
    expect(targetFor(c, allocations, "2026-12")).toBe(60_000);
  });

  it("a plain category resets monthly; available = target − spent", () => {
    const c = category("food", { target: 40_000 });
    const rows = budgetRows([c], [], [tx({ categoryId: "food", amount: 15_000 })], "2026-03");
    expect(rows[0]).toMatchObject({ target: 40_000, spent: 15_000, available: 25_000, pot: null });
  });

  it("a category with no target is untracked — spending it is not overspending", () => {
    const c = category("coffee");
    const rows = budgetRows([c], [], [tx({ categoryId: "coffee", amount: 3_000 })], "2026-03");
    expect(rows[0]).toMatchObject({ target: 0, spent: 3_000, tracked: false, available: null, pot: null });
  });

  it("an accumulating pot rolls, honours overrides, and goes negative without clamping", () => {
    const c = category("vacation", { target: 10_000, accumulating: true, createdAt: "2026-01-15" });
    const allocations = [{ id: "x", categoryId: "vacation", month: "2026-02", amount: 20_000 } as Allocation];
    // Jan 10k + Feb 20k (override) + Mar 10k = 40k allocated; 50k spent in Mar → pot −10k.
    const rows = budgetRows([c], allocations, [tx({ categoryId: "vacation", amount: 50_000, date: "2026-03-05" })], "2026-03");
    expect(rows[0]!.pot).toBe(-10_000);
    expect(rows[0]!.available).toBe(-10_000);
  });

  it("each category's pot counts only its own spending, through the shown month", () => {
    const trip = category("vacation", { target: 10_000, accumulating: true, createdAt: "2026-01-15" });
    const car = category("car", { target: 5_000, accumulating: true, createdAt: "2026-02-01" });
    const food = category("food", { target: 40_000 });
    const ts = [
      tx({ categoryId: "vacation", amount: 4_000, date: "2026-01-20" }),
      tx({ categoryId: "car", amount: 1_000, date: "2026-03-02" }),
      tx({ categoryId: "car", amount: 9_000, date: "2026-04-02" }),
      tx({ categoryId: "food", amount: 15_000, date: "2026-03-05" }),
      tx({ categoryId: "food", amount: 2_000, date: "2026-02-05" }),
    ];
    const rows = budgetRows([trip, car, food], [], ts, "2026-03");
    expect(rows.map((r) => [r.category.id, r.spent, r.pot, r.available])).toEqual([
      ["vacation", 0, 26_000, 26_000],
      ["car", 1_000, 9_000, 9_000],
      ["food", 15_000, null, 25_000],
    ]);
  });
});

describe("budgetRows with a Target keyed in (Targets' pad, unsaved)", () => {
  it("moves a plain Category's Target, bar and what is left, and no other Category's", () => {
    const food = category("food", { target: 40_000 });
    const fun = category("fun", { target: 10_000 });
    const ts = [tx({ categoryId: "food", amount: 15_000 }), tx({ categoryId: "fun", amount: 2_000 })];
    const rows = budgetRows([food, fun], [], ts, "2026-03", { categoryId: "food", amount: 12_500 });
    expect(rows[0]).toMatchObject({ target: 12_500, spent: 15_000, tracked: true, available: -2_500 });
    expect(rows[1]).toMatchObject({ target: 10_000, available: 8_000 });
  });

  it("takes the place of the month's own Target, and leaves the other months'", () => {
    const food = category("food", { target: 40_000 });
    const allocations = [{ id: "x", categoryId: "food", month: "2026-03", amount: 60_000 } as Allocation];
    expect(budgetRows([food], allocations, [], "2026-03", { categoryId: "food", amount: 5_000 })[0]).toMatchObject({ target: 5_000, available: 5_000 });
  });

  it("a keyed 0 is a Target of zero: the Category is untracked", () => {
    const food = category("food", { target: 40_000 });
    expect(budgetRows([food], [], [tx({ categoryId: "food", amount: 100 })], "2026-03", { categoryId: "food", amount: 0 })[0]).toMatchObject({ target: 0, tracked: false, available: null });
  });

  it("moves a pot by the difference for the month shown only", () => {
    const c = category("vacation", { target: 10_000, accumulating: true, createdAt: "2026-01-15" });
    // Jan 10k + Feb 10k + Mar 30k (keyed) = 50k allocated; 15k spent in Feb → pot 35k.
    const rows = budgetRows([c], [], [tx({ categoryId: "vacation", amount: 15_000, date: "2026-02-05" })], "2026-03", { categoryId: "vacation", amount: 30_000 });
    expect(rows[0]).toMatchObject({ target: 30_000, pot: 35_000, available: 35_000 });
  });
});

describe("monthName", () => {
  const long = (m: string, year: boolean) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString(undefined, { month: "long", ...(year ? { year: "numeric" } : {}), timeZone: "UTC" });
  it("is the month's name alone in this year", () => {
    expect(monthName("2026-12", "2026-03-10")).toBe(long("2026-12", false));
  });
  it("names the year too for a month of another year", () => {
    expect(monthName("2027-01", "2026-12-31")).toBe(long("2027-01", true));
    expect(monthName("2025-12", "2026-01-01")).toBe(long("2025-12", true));
  });
});

describe("averageSpent (Targets' Average: the three months before the month shown)", () => {
  const food = (date: string, amount: number) => tx({ categoryId: "food", date, amount });
  const old = tx({ kind: "income", date: "2025-01-05", amount: 1 });

  it("averages the three months before, leaving out the month shown and older ones", () => {
    const ts = [food("2025-11-30", 99_900), food("2025-12-01", 10_000), food("2026-01-15", 20_000), food("2026-02-28", 30_000), food("2026-03-01", 99_900), tx({ categoryId: "fun", date: "2026-02-01", amount: 500 })];
    expect(averageSpent(ts, "food", "2026-03", "2026-03-10")).toBe(20_000);
  });

  it("is zero with nothing spent, and with no history before the month shown", () => {
    expect(averageSpent([old], "food", "2026-03", "2026-03-10")).toBe(0);
    expect(averageSpent([], "food", "2026-03", "2026-03-10")).toBe(0);
    expect(averageSpent([food("2026-03-02", 5_000)], "food", "2026-03", "2026-03-10")).toBe(0);
  });

  it("divides by the months since the ledger's first Transaction, of any kind, when there are fewer than three", () => {
    expect(averageSpent([food("2026-02-20", 30_000)], "food", "2026-03", "2026-03-10")).toBe(30_000);
    const first = tx({ kind: "transfer", date: "2026-01-31", amount: 1, fromAccountId: "a", toAccountId: "b" });
    expect(averageSpent([first, food("2026-02-20", 30_000)], "food", "2026-03", "2026-03-10")).toBe(15_000);
  });

  it("counts a month in the history with nothing spent as zero", () => {
    expect(averageSpent([old, food("2026-02-20", 30_000)], "food", "2026-03", "2026-03-10")).toBe(10_000);
  });

  it("rounds up to the whole euro", () => {
    expect(averageSpent([old, food("2026-02-20", 10_000)], "food", "2026-03", "2026-03-10")).toBe(3_400);
    expect(averageSpent([old, food("2026-02-20", 1)], "food", "2026-03", "2026-03-10")).toBe(100);
  });

  it("leaves out of the divisor the months that haven't begun", () => {
    const ts = [old, food("2026-02-20", 30_000), food("2026-03-01", 10_000)];
    // Shown May: February and March count, April hasn't begun.
    expect(averageSpent(ts, "food", "2026-05", "2026-03-10")).toBe(20_000);
    expect(averageSpent(ts, "food", "2027-01", "2026-03-10")).toBe(0);
  });
});

describe("totalOver", () => {
  it("is the total by which the over Categories, pots included, are over; an untracked one is never over", () => {
    const cats = [category("food", { target: 10_000 }), category("fun", { target: 10_000 }), category("misc"), category("trip", { target: 5_000, accumulating: true, createdAt: "2026-03-01" })];
    const ts = [tx({ categoryId: "food", amount: 12_500 }), tx({ categoryId: "fun", amount: 100 }), tx({ categoryId: "misc", amount: 900 }), tx({ categoryId: "trip", amount: 8_000 })];
    expect(totalOver(budgetRows(cats, [], ts, "2026-03"))).toBe(5_500);
    expect(totalOver([])).toBe(0);
  });
});

describe("budgetUsed", () => {
  it("is the month's spending, the uncategorized included, against the sum of its Targets", () => {
    const cats = [category("food", { target: 30_000 }), category("fun", { target: 10_000 }), category("misc")];
    const alloc = [{ categoryId: "fun", month: "2026-03", amount: 5_000 }] as unknown as Parameters<typeof budgetUsed>[1];
    const ts = [
      tx({ categoryId: "food", amount: 12_000 }),
      tx({ categoryId: "misc", amount: 1_000 }),
      tx({ categoryId: "", amount: 500 }),
      tx({ categoryId: "food", amount: 9_999, date: "2026-02-28" }),
      tx({ kind: "income", categoryId: "", amount: 100_000 }),
    ];
    expect(budgetUsed(cats, alloc, ts, "2026-03")).toEqual({ spent: 13_500, target: 35_000 });
  });

  it("with no Targets, is what was spent against nothing", () => {
    expect(budgetUsed([category("food")], [], [tx({ categoryId: "food", amount: 700 })], "2026-03")).toEqual({ spent: 700, target: 0 });
  });
});

describe("payeeIndex", () => {
  it("keeps the most recent shape per payee, case-insensitively", () => {
    const ts = [
      tx({ payee: "Albert Heijn", categoryId: "food", accountId: "a", amount: 1_000, date: "2026-03-01" }),
      tx({ payee: "albert heijn", categoryId: "household", accountId: "b", amount: 2_000, date: "2026-03-09" }),
    ];
    const idx = payeeIndex(ts);
    expect(idx).toHaveLength(1);
    expect(idx[0]).toMatchObject({ categoryId: "household", accountId: "b", amount: 2_000 });
  });
});

describe("transferCounterparts", () => {
  it("finds the other side of a both-sides import", () => {
    const out = tx({ id: "1", kind: "expense", accountId: "checking", amount: 20_000, date: "2026-03-02" });
    const inn = tx({ id: "2", kind: "income", accountId: "savings", amount: 20_000, date: "2026-03-02" });
    const other = tx({ id: "3", kind: "income", accountId: "savings", amount: 21_000, date: "2026-03-02" });
    expect(transferCounterparts(out, [out, inn, other]).map((t) => t.id)).toEqual(["2"]);
  });
});

describe("monthAdd", () => {
  it("crosses year boundaries both ways", () => {
    expect(monthAdd("2026-12", 1)).toBe("2027-01");
    expect(monthAdd("2026-01", -1)).toBe("2025-12");
    expect(monthAdd("2026-03", 12)).toBe("2027-03");
  });
});

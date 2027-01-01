import { describe, expect, it } from "vitest";
import type { Allocation, CategorizeRule, LedgerCategory, Transaction } from "./types";
import { afterPick, afterSkip, afterUndo, choicesFor, FRESH, leftAfter, shownOf, showing, suggestionFor, sweepOf, waitingOf, type CategorizeState } from "./categorize";
import { payeeCategoryIndex } from "./suggest";

function tx(id: string, partial: Partial<Transaction> = {}): Transaction {
  return { id, type: "ledger_transaction", createdAt: "2026-01-01", kind: "expense", date: "2026-03-10", amount: 1000, accountId: "a", categoryId: "", payee: id, note: "", ...partial } as unknown as Transaction;
}

function category(id: string, partial: Partial<LedgerCategory> = {}): LedgerCategory {
  return { id, type: "ledger_category", title: id, createdAt: "2026-01-01", kind: "expense", group: "", target: 0, accumulating: false, ...partial } as unknown as LedgerCategory;
}

function rule(partial: Partial<CategorizeRule>): CategorizeRule {
  return { id: Math.random().toString(36).slice(2), match: "", mode: "contains", kind: "both", categoryId: "", never: false, ...partial } as unknown as CategorizeRule;
}

/** The ledger after filing `id` under `categoryId`: what the store holds once a pick is saved. */
const filed = (all: Transaction[], id: string, categoryId: string) => all.map((t) => (t.id === id ? { ...t, categoryId } : t));
const ids = (ts: Transaction[]) => ts.map((t) => t.id);

describe("the waiting Transactions", () => {
  it("are the uncategorized expenses and income, newest first; filed ones, transfers and adjustments never wait", () => {
    const all = [
      tx("old", { date: "2026-03-01" }),
      tx("new", { date: "2026-03-20" }),
      tx("pay", { date: "2026-03-15", kind: "income" }),
      tx("done", { date: "2026-03-25", categoryId: "food" }),
      tx("move", { date: "2026-03-26", kind: "transfer" }),
      tx("fix", { date: "2026-03-27", kind: "adjustment" }),
    ];
    expect(ids(waitingOf(all, FRESH))).toEqual(["new", "pay", "old"]);
    expect(shownOf(all, FRESH)?.id).toBe("new");
  });

  it("break a tie on the day by the newest made first", () => {
    const all = [tx("first", { createdAt: "2026-03-10T08:00" }), tx("second", { createdAt: "2026-03-10T09:00" })];
    expect(ids(waitingOf(all, FRESH))).toEqual(["second", "first"]);
  });

  it("are none with nothing uncategorized", () => {
    expect(shownOf([tx("done", { categoryId: "food" })], FRESH)).toBeUndefined();
  });
});

describe("the next Transaction", () => {
  const all = [tx("a", { date: "2026-03-30" }), tx("b", { date: "2026-03-20" }), tx("c", { date: "2026-03-10" })];

  it("after a pick is the next newest, even before the store says the picked one is filed", () => {
    const state = afterPick(FRESH, "a");
    expect(shownOf(all, state)?.id).toBe("b");
    expect(shownOf(filed(all, "a", "food"), state)?.id).toBe("b");
    expect(waitingOf(all, state)).toHaveLength(2);
  });

  it("after a Skip is the next one, and the skipped one waits behind the rest", () => {
    const state = afterSkip(FRESH, "a");
    expect(shownOf(all, state)?.id).toBe("b");
    expect(ids(waitingOf(all, state))).toEqual(["b", "c", "a"]);
  });

  it("once the rest are filed, skipped ones come round again, in the order they were skipped", () => {
    let state: CategorizeState = afterSkip(FRESH, "a");
    state = afterSkip(state, "b");
    state = afterPick(state, "c");
    const rest = filed(all, "c", "food");
    expect(shownOf(rest, state)?.id).toBe("a");
    // Skipped again, it goes behind the other skipped one.
    state = afterSkip(state, "a");
    expect(ids(waitingOf(rest, state))).toEqual(["b", "a"]);
  });

  it("after an Undo is the undone one again, shown before the rest", () => {
    let state = afterPick(FRESH, "a");
    state = afterPick(state, "b");
    state = afterUndo(state, "a");
    // The store has put it back to uncategorized.
    const back = filed(all, "b", "food");
    expect(shownOf(back, state)?.id).toBe("a");
    expect(ids(waitingOf(back, state))).toEqual(["a", "c"]);
  });

  it("after an Undo of a skipped one that was then picked is that one, still counted as waiting", () => {
    let state = afterSkip(FRESH, "c");
    state = showing(state, "c");
    state = afterPick(state, "c");
    state = afterUndo(state, "c");
    expect(shownOf(all, state)?.id).toBe("c");
    expect(waitingOf(all, state)).toHaveLength(3);
  });

  it("chosen by hand is that one, while it still waits", () => {
    const state = showing(FRESH, "c");
    expect(shownOf(all, state)?.id).toBe("c");
    expect(shownOf(filed(all, "c", "food"), state)?.id).toBe("a");
  });
});

describe("what would be left", () => {
  const food = category("food", { target: 10_000 });
  const rent = category("rent", { target: 50_000, accumulating: true, createdAt: "2026-02-01" });
  const misc = category("misc");
  const salary = category("salary", { kind: "income" });
  const categories = [food, rent, misc, salary];

  it("is each expense Category's Target less what it has spent in the Transaction's month and the Transaction itself", () => {
    const t = tx("t", { date: "2026-03-10", amount: 2_500 });
    const ledger = [tx("x", { date: "2026-03-02", amount: 3_000, categoryId: "food" }), tx("y", { date: "2026-02-02", amount: 9_000, categoryId: "food" }), t];
    const left = leftAfter(categories, [], ledger, t);
    expect(left.get("food")).toBe(4_500);
  });

  it("reads the Transaction's own month, its override Target included, not this month", () => {
    const t = tx("t", { date: "2026-01-10", amount: 1_000 });
    const override = { id: "o", type: "ledger_allocation", categoryId: "food", month: "2026-01", amount: 2_000 } as unknown as Allocation;
    expect(leftAfter(categories, [override], [t], t).get("food")).toBe(1_000);
  });

  it("goes below zero when the Transaction would overspend", () => {
    const t = tx("t", { amount: 12_000 });
    expect(leftAfter(categories, [], [t], t).get("food")).toBe(-2_000);
  });

  it("is a pot's balance through that month, less the Transaction", () => {
    const t = tx("t", { date: "2026-03-10", amount: 20_000 });
    const ledger = [tx("x", { date: "2026-02-10", amount: 30_000, categoryId: "rent" }), t];
    // Two months of 500 in (February, March), 300 out, then this 200.
    expect(leftAfter(categories, [], ledger, t).get("rent")).toBe(50_000);
  });

  it("is nothing for a Category with no Target, and income has no figure at all", () => {
    const t = tx("t");
    const left = leftAfter(categories, [], [t], t);
    expect(left.get("misc")).toBeNull();
    expect(left.has("salary")).toBe(false);
    expect(leftAfter(categories, [], [tx("p", { kind: "income" })], tx("p", { kind: "income" })).size).toBe(0);
  });
});

describe("the Categories offered", () => {
  const categories = [category("Transport", { group: "Living" }), category("Food", { group: "Living" }), category("Books", { group: "Fun" }), category("Salary", { kind: "income" }), category("Gifts", { kind: "income" })];

  it("are the expense Categories for an expense, by group then name, the suggested one first", () => {
    expect(choicesFor(categories, tx("t"), "Transport").map((c) => c.id)).toEqual(["Transport", "Books", "Food"]);
    expect(choicesFor(categories, tx("t"), undefined).map((c) => c.id)).toEqual(["Books", "Food", "Transport"]);
  });

  it("are income Categories only for income", () => {
    expect(choicesFor(categories, tx("t", { kind: "income" }), undefined).map((c) => c.id)).toEqual(["Gifts", "Salary"]);
  });
});

describe("the suggestion", () => {
  const history = [tx("h", { payee: "Albert Heijn", categoryId: "food", date: "2026-01-01" })];
  const index = payeeCategoryIndex(history);

  it("comes from history, as the Auto-categorize sweep reads it", () => {
    expect(suggestionFor(tx("t", { payee: "ALBERT HEIJN 1543" }), index, [])).toEqual({ categoryId: "food", why: "history" });
  });

  it("comes from a Categorize rule first, naming it", () => {
    const r = rule({ match: "albert", categoryId: "household" });
    expect(suggestionFor(tx("t", { payee: "Albert Heijn" }), index, [r])).toEqual({ categoryId: "household", why: "rule", rule: r });
  });

  it("is a never when the payee is set to never, whatever history says", () => {
    const r = rule({ match: "albert", never: true });
    expect(suggestionFor(tx("t", { payee: "Albert Heijn" }), index, [r])).toEqual({ why: "never", rule: r });
  });

  it("is nothing for a payee neither rules nor history know", () => {
    expect(suggestionFor(tx("t", { payee: "Bakery" }), index, [])).toBeNull();
  });
});

describe("the Auto-categorize sweep", () => {
  const history = [tx("h", { payee: "Bakery", categoryId: "food", date: "2026-02-01" })];
  const index = payeeCategoryIndex(history);
  const rules = [rule({ match: "cinema", categoryId: "fun", kind: "expense" }), rule({ match: "amazon", never: true })];
  const inbox = [tx("1", { payee: "Bakery" }), tx("2", { payee: "Cinema" }), tx("3", { payee: "Amazon" }), tx("4", { payee: "Garage" }), tx("5", { payee: "" })];

  it("files what a rule or history knows, by the rule's or history's Category", () => {
    expect(sweepOf(inbox, index, rules).filings).toEqual([
      { id: "1", categoryId: "food" },
      { id: "2", categoryId: "fun" },
    ]);
  });

  it("counts the never-ruled apart from those with nothing to go on, out of the whole inbox", () => {
    const sweep = sweepOf(inbox, index, rules);
    expect(sweep.vetoed).toBe(1);
    expect(sweep.total).toBe(5);
  });
});

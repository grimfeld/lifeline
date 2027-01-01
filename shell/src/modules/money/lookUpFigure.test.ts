import { describe, expect, it } from "vitest";
import { formatCents } from "@lifeline/app-ledger";
import { lookUpFigure, type LookUpGlance } from "./lookUpFigure";

/** A Workspace with a bit of everything; each case changes what it is about. */
function glance(over: { ledger?: Partial<LookUpGlance["ledger"]>; pocket?: Partial<LookUpGlance["pocket"]>; prices?: Partial<LookUpGlance["prices"]> } = {}): LookUpGlance {
  return {
    today: "2026-03-10",
    ledger: { netWorth: 100_000, netWorthTrend: undefined, budget: { spent: 0, target: 0 }, transactions: { count: 340, uncategorized: 12 }, accounts: 3, nextDue: "2026-03-13", rules: 4, spent: 12_345, ...over.ledger },
    pocket: { left: 4_250, ...over.pocket },
    prices: { products: 27, ...over.prices },
  };
}
const text = (key: string, g: LookUpGlance) => lookUpFigure(key, g)?.text;
/** March, as the runner's locale names it: CI runs these tests on a French desk too. */
const march = new Date(Date.UTC(2026, 2, 1)).toLocaleDateString(undefined, { month: "long", timeZone: "UTC" });

describe("Look up's figures", () => {
  it("Overview: this month's name", () => {
    expect(text("overview", glance())).toBe(march);
  });

  it("Transactions: how many are uncategorized, or the total when none are, and says so when there are none", () => {
    expect(text("transactions", glance())).toBe("12 uncategorized");
    expect(text("transactions", glance({ ledger: { transactions: { count: 340, uncategorized: 0 } } }))).toBe("340");
    expect(lookUpFigure("transactions", glance({ ledger: { transactions: { count: 0, uncategorized: 0 } } }))).toEqual({ text: "None yet", tone: "muted" });
  });

  it("Pocket: what is left across the running Allowances, loud when overspent, and no amount with none running", () => {
    expect(lookUpFigure("pocket", glance())).toEqual({ amount: formatCents(4_250), text: "left" });
    expect(lookUpFigure("pocket", glance({ pocket: { left: -500 } }))).toEqual({ amount: formatCents(-500), text: "left", tone: "destructive" });
    expect(lookUpFigure("pocket", glance({ pocket: { left: undefined } }))).toEqual({ text: "None running", tone: "muted" });
  });

  it("Accounts: how many are open, and says so when there are none", () => {
    expect(text("accounts", glance())).toBe("3");
    expect(lookUpFigure("accounts", glance({ ledger: { accounts: 0 } }))).toEqual({ text: "None yet", tone: "muted" });
  });

  it("Recurring: the next due day, said as the Dues list says it, or nothing due", () => {
    expect(text("recurring", glance())).toBe("Due in 3 days");
    expect(lookUpFigure("recurring", glance({ ledger: { nextDue: "2026-03-08" } }))).toEqual({ text: "Due 2 days ago", tone: "destructive" });
    expect(lookUpFigure("recurring", glance({ ledger: { nextDue: undefined } }))).toEqual({ text: "Nothing due", tone: "muted" });
  });

  it("Rules: how many of the user's own, and says so when there are none", () => {
    expect(text("rules", glance())).toBe("4");
    expect(lookUpFigure("rules", glance({ ledger: { rules: 0 } }))).toEqual({ text: "None yet", tone: "muted" });
  });

  it("Reports: this month's spending, and no zero amount when nothing was spent", () => {
    expect(lookUpFigure("reports", glance())).toEqual({ amount: formatCents(12_345), text: "spent" });
    expect(lookUpFigure("reports", glance({ ledger: { spent: 0 } }))).toEqual({ text: "Nothing spent", tone: "muted" });
  });

  it("Prices: how many Products, and says so when there are none", () => {
    expect(text("prices", glance())).toBe("27");
    expect(lookUpFigure("prices", glance({ prices: { products: 0 } }))).toEqual({ text: "None yet", tone: "muted" });
  });

  it("a place it knows nothing of has no figure", () => {
    expect(lookUpFigure("elsewhere", glance())).toBeUndefined();
  });
});

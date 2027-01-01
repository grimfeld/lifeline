import { describe, expect, it } from "vitest";
import { pocketGlanceOf } from "./glance";
import type { Allowance, Spend } from "./domain/types";

const TODAY = "2026-09-10";
const allowance = (id: string, amount: number, from = "2026-09-01", period = "month") => ({ id, type: "pocket_allowance", title: "", name: id, period, from, to: "", amount }) as unknown as Allowance;
const spend = (allowanceId: string, amount: number) => ({ id: Math.random().toString(36).slice(2), type: "pocket_spend", title: "", createdAt: TODAY, allowanceId, amount, date: TODAY, label: "" }) as unknown as Spend;

describe("pocketGlanceOf", () => {
  it("is what is left across the running Allowances, an overspent one taking its share off", () => {
    const g = pocketGlanceOf([allowance("food", 30_000), allowance("fun", 5_000), allowance("august", 9_999, "2026-08-01"), allowance("october", 7_777, "2026-10-01")], [spend("food", 12_000), spend("fun", 6_000), spend("august", 1)], TODAY);
    expect(g.left).toBe(17_000);
  });

  it("has nothing to say with no running Allowance, rather than a left of nothing", () => {
    expect(pocketGlanceOf([], [], TODAY).left).toBeUndefined();
    expect(pocketGlanceOf([allowance("august", 9_999, "2026-08-01")], [], TODAY).left).toBeUndefined();
  });
});

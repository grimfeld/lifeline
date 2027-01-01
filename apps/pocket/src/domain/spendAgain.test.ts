import { describe, expect, it } from "vitest";
import type { Allowance, Spend } from "./types";
import { spendAgain } from "./spendAgain";

const TODAY = "2026-09-15";

function allowance(partial: Partial<Allowance>): Allowance {
  return {
    id: partial.id ?? Math.random().toString(36).slice(2),
    type: "pocket_allowance",
    title: "",
    tags: [],
    folder: "",
    createdAt: "2026-01-01",
    updatedAt: "",
    deleted: 0,
    name: "Eating out",
    period: "month",
    from: "2026-09-01",
    to: "",
    amount: 30000,
    emoji: "",
    color: "",
    ...partial,
  } as Allowance;
}

function spend(allowanceId: string, label: string, amount: number, date = "2026-09-10", createdAt = `${date}T12:00:00Z`): Spend {
  return { id: Math.random().toString(36).slice(2), type: "pocket_spend", title: "", tags: [], folder: "", createdAt, updatedAt: "", deleted: 0, allowanceId, amount, date, label } as Spend;
}

const shown = (entries: ReturnType<typeof spendAgain>) => entries.map((e) => `${e.label} ${e.amount} ${e.times}x ${e.allowance.id}`);

describe("spendAgain", () => {
  it("groups Spends by Allowance name and label, ignoring case and spaces around them, with the latest amount and spelling", () => {
    const sep = allowance({ id: "sep" });
    const spends = [spend("sep", "Lunch", 1200, "2026-09-02"), spend("sep", "  lunch ", 1250, "2026-09-09"), spend("sep", "LUNCH", 1100, "2026-09-05")];
    expect(shown(spendAgain([sep], spends, TODAY))).toEqual(["lunch 1250 3x sep"]);
  });

  it("puts the most repeated first and, between as many, the most recent; a Spend with no label is never one", () => {
    const sep = allowance({ id: "sep" });
    const spends = [
      spend("sep", "Cinema", 900, "2026-09-03"),
      spend("sep", "Coffee", 300, "2026-09-01"),
      spend("sep", "Coffee", 300, "2026-09-02"),
      spend("sep", "Pizza", 1500, "2026-09-04"),
      spend("sep", "Cinema", 900, "2026-09-03", "2026-09-03T08:00:00Z"),
      spend("sep", "Pizza", 1400, "2026-09-03"),
      spend("sep", "", 5000, "2026-09-14"),
      spend("sep", "  ", 5000, "2026-09-14"),
    ];
    // Coffee, Cinema and Pizza are twice each: Pizza's latest is the 4th, Cinema's the 3rd at noon, Coffee's the 2nd.
    expect(shown(spendAgain([sep], spends, TODAY))).toEqual(["Pizza 1500 2x sep", "Cinema 900 2x sep", "Coffee 300 2x sep"]);
    expect(shown(spendAgain([sep], [...spends, spend("sep", "coffee", 350, "2026-09-05")], TODAY))[0]).toBe("coffee 350 3x sep");
  });

  it("counts the Spends of every period and spends into the running Allowance of that name, whatever its case and spaces", () => {
    const aug = allowance({ id: "aug", name: "Eating out", from: "2026-08-01" });
    const sep = allowance({ id: "sep", name: " eating OUT ", from: "2026-09-01" });
    const spends = [spend("aug", "Lunch", 1200, "2026-08-20"), spend("aug", "Lunch", 1300, "2026-08-27")];
    expect(shown(spendAgain([aug, sep], spends, TODAY))).toEqual(["Lunch 1300 2x sep"]);
  });

  it("leaves out what only an ended or upcoming Allowance has: there is nothing running to spend from", () => {
    const aug = allowance({ id: "aug", name: "Books", from: "2026-08-01" });
    const oct = allowance({ id: "oct", name: "Books", from: "2026-10-01" });
    expect(spendAgain([aug, oct], [spend("aug", "Novel", 1500, "2026-08-20")], TODAY)).toEqual([]);
  });

  it("leaves out, rather than guesses, a name two running Allowances share", () => {
    const month = allowance({ id: "month", name: "Coffee", period: "month", from: "2026-09-01" });
    const week = allowance({ id: "week", name: "coffee", period: "week", from: "2026-09-14" });
    const other = allowance({ id: "other", name: "Books" });
    const spends = [spend("month", "Flat white", 350), spend("week", "Flat white", 350), spend("other", "Novel", 1500)];
    expect(shown(spendAgain([month, week, other], spends, TODAY))).toEqual(["Novel 1500 1x other"]);
  });

  it("lists an entry only while its Allowance can still cover the latest amount: exactly enough is enough", () => {
    const coffee = allowance({ id: "coffee", name: "Coffee", amount: 1000 });
    const spends = [spend("coffee", "Flat white", 350, "2026-09-02"), spend("coffee", "Flat white", 350, "2026-09-03")];
    // 1000 given, 700 spent: 300 left can't cover 350.
    expect(spendAgain([coffee], spends, TODAY)).toEqual([]);
    // 1050 given: 350 left covers 350 exactly, and the entry says what is left.
    const more = { ...coffee, amount: 1050 };
    expect(spendAgain([more], spends, TODAY)).toEqual([expect.objectContaining({ label: "Flat white", amount: 350, left: 350, allowance: more })]);
  });
});

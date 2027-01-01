// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { describe, expect, it, vi } from "vitest";
import { act } from "react";
import { getDocument, patchDocument, putDocument } from "@lifeline/core";
import { choose, click, control, has, peekTests, settle, showWithToasts, until } from "@lifeline/parts/testing";
import { ledgerApp } from "../index";
import { formatCents } from "../domain/money";
import type { Transaction } from "../domain/types";
import { CategorizeScreen } from "./CategorizeScreen";

/** The next save fails, as a write the store refuses would; the rest go through. */
const saves = vi.hoisted(() => ({ failNext: false }));
vi.mock("../data/repo", async (original) => {
  const repo = await original<typeof import("../data/repo")>();
  return {
    ...repo,
    categorizeTransaction: async (id: string, categoryId: string) => {
      if (saves.failNext) {
        saves.failNext = false;
        throw new Error("offline");
      }
      return repo.categorizeTransaction(id, categoryId);
    },
  };
});

/** Categorize draws what the Ledger holds and files through its operations (spec #950). */
peekTests([ledgerApp]);

const account = { type: "ledger_account", title: "Checking", flavor: "checking", openingBalance: 0, archived: false, importMapping: null };
const expense = (title: string, target = 0) => ({ type: "ledger_category", title, kind: "expense", group: "", target, accumulating: false });
const spend = (payee: string, date: string, amount: number, categoryId = "", note = "") => ({ type: "ledger_transaction", kind: "expense", date, amount, accountId: "$0", fromAccountId: "", toAccountId: "", categoryId, payee, note, importId: "", paypalId: "", bankPayee: "" });

/** Put the Documents in order (a later one may name an earlier one's id as `$0`, `$1`…) and return their ids. */
async function seed(...docs: Record<string, unknown>[]): Promise<string[]> {
  const ids: string[] = [];
  for (const d of docs) {
    const filled = Object.fromEntries(Object.entries(d).map(([k, v]) => [k, typeof v === "string" && /^\$\d+$/.test(v) ? ids[Number(v.slice(1))] : v]));
    ids.push((await putDocument({ title: "", body: "", ...filled } as never)).id);
  }
  return ids;
}

/** A ledger with two Categories, one filed Bakery visit (history) and three waiting: Bakery newest, then Cinema, then Garage. */
async function inbox() {
  const ids = await seed(
    account,
    expense("Food", 20_000),
    expense("Fun"),
    spend("Bakery", "2026-02-01", 500, "$1"),
    spend("Bakery", "2026-03-20", 1_250, "", "croissants"),
    spend("Cinema", "2026-03-15", 2_000),
    spend("Garage", "2026-03-10", 9_000),
  );
  await showWithToasts(<CategorizeScreen />);
  await until(() => shownPayee() === "Bakery");
  return { food: ids[1]!, fun: ids[2]!, bakery: ids[4]!, cinema: ids[5]!, garage: ids[6]! };
}

const shownPayee = () => document.querySelector("[data-categorize-payee]")?.textContent ?? "";
const choices = () => [...document.querySelectorAll<HTMLElement>("[data-categorize-choices] button")];
const status = () => document.querySelector("[role=status]")?.textContent ?? "";
const categoryOf = async (id: string) => (await getDocument<Transaction>(id))?.categoryId;

describe("the Transaction shown", () => {
  it("is the newest waiting, with its payee, amount, day, Account, note and why a Category is suggested", async () => {
    await inbox();
    const card = document.querySelector("[data-categorize-card]")!.textContent!;
    expect(card).toContain(formatCents(1_250));
    expect(card).toContain("Checking");
    expect(card).toContain("croissants");
    expect(card).toMatch(/history/i);
    expect(document.body.textContent).toContain("3 waiting");
  });

  it("offers the suggested Category first, marked, and what each expense Category would have left in its month", async () => {
    await inbox();
    expect(choices()[0]!.textContent).toMatch(/^Food/);
    expect(choices()[0]!.textContent).toMatch(/suggested/i);
    // €200 Target, nothing spent in March, less this €12.50.
    expect(choices()[0]!.textContent).toContain(formatCents(18_750));
    expect(choices()[1]!.textContent).toMatch(/^Fun/);
    expect(choices()[1]!.textContent).toMatch(/no target/i);
  });

  it("says when the payee is set to never", async () => {
    await putDocument({ type: "ledger_rule", title: "", match: "bakery", mode: "contains", kind: "both", categoryId: "", never: true } as never);
    await inbox();
    expect(document.querySelector("[data-categorize-card]")!.textContent).toMatch(/never/i);
    expect(choices()[0]!.textContent).not.toMatch(/suggested/i);
  });
});

describe("a pick", () => {
  it("files the Transaction and shows the next, with keyboard focus on its first Category and the result read out", async () => {
    const { bakery, food } = await inbox();
    await click(choices()[0]!);
    expect(await until(() => shownPayee() === "Cinema")).toBe(true);
    expect(await categoryOf(bakery)).toBe(food);
    expect(status()).toMatch(/Filed Bakery under Food/);
    expect(document.activeElement).toBe(choices()[0]);
    expect(document.body.textContent).toContain("2 waiting");
  });

  it("is undone by Undo, which puts it back to uncategorized and shows it again, focused", async () => {
    const { bakery } = await inbox();
    await click(choices()[0]!);
    await until(() => shownPayee() === "Cinema");
    await click(control("Undo", "button"));
    expect(await until(() => shownPayee() === "Bakery")).toBe(true);
    expect(await until(async () => (await categoryOf(bakery)) === "")).toBe(true);
    expect(status()).toMatch(/Bakery is back/);
    expect(document.activeElement).toBe(choices()[0]);
  });

  it("that fails says so, and the Transaction stays shown", async () => {
    const { bakery } = await inbox();
    saves.failNext = true;
    await click(choices()[0]!);
    await settle(50);
    expect(shownPayee()).toBe("Bakery");
    expect(document.body.textContent).toMatch(/Couldn't file Bakery/);
    expect(await categoryOf(bakery)).toBe("");
  });
});

describe("Skip", () => {
  it("leaves it waiting and shows the next, focused; once the rest are filed it comes round again", async () => {
    const { bakery } = await inbox();
    await click(control("Skip", "button"));
    expect(await until(() => shownPayee() === "Cinema")).toBe(true);
    expect(status()).toMatch(/Skipped Bakery/);
    expect(document.activeElement).toBe(choices()[0]);
    expect(document.body.textContent).toContain("3 waiting");
    await click(choices()[0]!);
    await until(() => shownPayee() === "Garage");
    await click(choices()[0]!);
    expect(await until(() => shownPayee() === "Bakery")).toBe(true);
    expect(await categoryOf(bakery)).toBe("");
  });
});

describe("with nothing waiting", () => {
  it("says so once the last is filed, and keyboard focus goes to that", async () => {
    await seed(account, expense("Food"), spend("Bakery", "2026-03-20", 1_250));
    await showWithToasts(<CategorizeScreen />);
    await until(() => shownPayee() === "Bakery");
    await click(choices()[0]!);
    expect(await until(() => /Nothing waiting/.test(document.body.textContent!))).toBe(true);
    expect(document.activeElement?.textContent).toMatch(/Nothing waiting/);
  });

  it("with nothing imported, says so and offers a way to import", async () => {
    await seed(account, expense("Food"));
    await showWithToasts(<CategorizeScreen />);
    expect(await until(() => /Nothing imported yet/.test(document.body.textContent!))).toBe(true);
    expect(await until(() => has("Import", "button"))).toBe(true);
  });

  it("with no Categories yet, offers New category", async () => {
    await seed(account, spend("Bakery", "2026-03-20", 1_250));
    await showWithToasts(<CategorizeScreen />);
    await until(() => shownPayee() === "Bakery");
    expect(await until(() => has("New category", "button"))).toBe(true);
  });
});

describe("around the Transaction shown", () => {
  it("Edit opens it in the Transaction dialog, and Rules goes to the Categorize rules", async () => {
    await inbox();
    expect([...document.querySelectorAll("a")].find((a) => a.textContent?.trim() === "Rules")?.getAttribute("href")).toBe("/app/ledger?tab=rules");
    await click(control("Edit", "button"));
    expect(await until(() => document.querySelector<HTMLInputElement>("#tx-payee")?.value === "Bakery")).toBe(true);
    expect(has("Name PayPal payees", "button")).toBe(false);
  });

  it("offers Name PayPal payees for a payee the bank filed under PayPal, and only for one", async () => {
    await seed(account, expense("Food"), spend("PAYPAL EUROPE S.A.R.L.", "2026-03-20", 1_250), spend("Bakery", "2026-03-10", 500));
    await showWithToasts(<CategorizeScreen />);
    await until(() => shownPayee().startsWith("PAYPAL"));
    await click(control("Name PayPal payees", "button"));
    expect(await until(() => /Name the PayPal payees/.test(document.body.textContent!))).toBe(true);
    await click(control("Cancel", "button"));
    await click(control("Skip", "button"));
    await until(() => shownPayee() === "Bakery");
    expect(has("Name PayPal payees", "button")).toBe(false);
  });

  it("shows a payee the PayPal sweep named at once, and moves focus on from the button that goes with the old name", async () => {
    const [, , paypal] = await seed(account, expense("Food"), spend("PAYPAL EUROPE S.A.R.L.", "2026-03-20", 1_250));
    await showWithToasts(<CategorizeScreen />);
    await until(() => shownPayee().startsWith("PAYPAL"));
    await click(control("Name PayPal payees", "button"));
    await act(async () => void (await patchDocument(paypal!, { payee: "Spotify", paypalId: "PP1" })));
    await click(control("Cancel", "button"));
    expect(await until(() => shownPayee() === "Spotify")).toBe(true);
    expect(has("Name PayPal payees", "button")).toBe(false);
    expect(await until(() => document.activeElement === choices()[0])).toBe(true);
  });

  it("drops a Transaction given a Category in Edit, and moves focus on to the next one", async () => {
    const { bakery, food } = await inbox();
    await click(control("Edit", "button"));
    await choose("Category", "Food");
    await click(control("Save", "button"));
    expect(await until(() => shownPayee() === "Cinema")).toBe(true);
    expect(await categoryOf(bakery)).toBe(food);
    expect(await until(() => document.activeElement === choices()[0])).toBe(true);
  });

  it("drops a Transaction deleted in Edit; with none left, focus goes to that", async () => {
    await seed(account, expense("Food"), spend("Bakery", "2026-03-20", 1_250));
    await showWithToasts(<CategorizeScreen />);
    await until(() => shownPayee() === "Bakery");
    await click(control("Edit", "button"));
    await click(control("Delete", "button"));
    expect(await until(() => /Nothing waiting|Nothing imported/.test(document.activeElement?.textContent ?? ""))).toBe(true);
  });

  it("keeps showing a Transaction Edit left uncategorized, though its new day puts another first", async () => {
    const { bakery } = await inbox();
    await click(control("Edit", "button"));
    await act(async () => void (await patchDocument(bakery, { date: "2026-01-01" })));
    await settle(50);
    expect(shownPayee()).toBe("Bakery");
  });
});

const rows = () => [...document.querySelectorAll<HTMLElement>("[data-categorize-list] button")];
const marked = () => rows().filter((r) => r.getAttribute("aria-current") === "true").map((r) => r.textContent);

describe("the waiting list at the desk", () => {
  it("lists every waiting Transaction with its day and amount, the shown one marked", async () => {
    await inbox();
    expect(rows().map((r) => r.textContent)).toEqual([expect.stringMatching(/^Bakery/), expect.stringMatching(/^Cinema/), expect.stringMatching(/^Garage/)]);
    expect(rows()[1]!.textContent).toContain(formatCents(2_000));
    expect(marked()).toEqual([expect.stringMatching(/^Bakery/)]);
  });

  it("shows the one chosen, in place, with focus on its first Category; after it comes the newest waiting", async () => {
    const { garage, fun } = await inbox();
    await click(rows()[2]!);
    expect(await until(() => shownPayee() === "Garage")).toBe(true);
    expect(marked()).toEqual([expect.stringMatching(/^Garage/)]);
    expect(rows().map((r) => r.textContent![0])).toEqual(["B", "C", "G"]);
    expect(document.activeElement).toBe(choices()[0]);
    await click(choices().find((c) => c.textContent!.startsWith("Fun"))!);
    expect(await until(() => shownPayee() === "Bakery")).toBe(true);
    expect(await categoryOf(garage)).toBe(fun);
    expect(await until(() => rows().length === 2)).toBe(true);
  });

  it("is not there on a phone", async () => {
    const desk = window.matchMedia;
    window.matchMedia = ((q: string) => ({ matches: true, media: q, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
    try {
      await inbox();
      expect(document.querySelector("[data-categorize-list]")).toBeNull();
    } finally {
      window.matchMedia = desk;
    }
  });
});

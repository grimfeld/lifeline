// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { act, type ReactElement } from "react";
import { describe, expect, it, vi } from "vitest";
import { documentsOf, formatHuman, getDocument, patchDocument, putDocument } from "@lifeline/core";
import { choose, click, control, fill, has, peekTests, settle, showWithToasts, until } from "@lifeline/parts/testing";
import { ledgerApp } from "../index";
import { formatCents } from "../domain/money";
import type { Transaction } from "../domain/types";
import { CategorizeScreen } from "./CategorizeScreen";

/** The next save fails, as a write the store refuses would; the rest go through. `failRule`: removing a rule fails. */
const saves = vi.hoisted(() => ({ failNext: false, fail: "", failRule: false }));
vi.mock("../data/repo", async (original) => {
  const repo = await original<typeof import("../data/repo")>();
  return {
    ...repo,
    categorizeTransaction: async (id: string, categoryId: string) => {
      if (id === saves.fail) throw new Error("offline");
      if (saves.failNext) {
        saves.failNext = false;
        throw new Error("offline");
      }
      return repo.categorizeTransaction(id, categoryId);
    },
    deleteRule: async (id: string) => {
      if (saves.failRule) throw new Error("offline");
      return repo.deleteRule(id);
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

/**
 * A ledger with two Categories, one filed Bakery visit (history) and three waiting: Bakery newest, then Cinema, then Garage.
 * Unwrapped, it returns once the keyboard focus is on its Categories, where the page's keys act: a key pressed before would be no one's.
 */
async function inbox(wrap?: (screen: ReactElement) => ReactElement) {
  const ids = await seed(
    account,
    expense("Food", 20_000),
    expense("Fun"),
    spend("Bakery", "2026-02-01", 500, "$1"),
    spend("Bakery", "2026-03-20", 1_250, "", "croissants"),
    spend("Cinema", "2026-03-15", 2_000),
    spend("Garage", "2026-03-10", 9_000),
  );
  await showWithToasts(wrap ? wrap(<CategorizeScreen />) : <CategorizeScreen />);
  await until(() => shownPayee() === "Bakery");
  if (!wrap) expect(await untilFocused()).toBe(true);
  return { food: ids[1]!, fun: ids[2]!, bakery: ids[4]!, cinema: ids[5]!, garage: ids[6]! };
}

/** Once the keyboard focus has landed on the Categories or the suggestion in them. */
const untilFocused = () => until(() => !!document.activeElement?.closest("[data-categorize-choices]"));
const shownPayee = () => document.querySelector("[data-categorize-payee]")?.textContent ?? "";
const choices = () => [...document.querySelectorAll<HTMLElement>("[data-categorize-choices] button")];
/** The Categories as a group: where focus goes when none is suggested. */
const categoriesGroup = () => document.querySelector("[data-categorize-choices]");
const status = () => document.querySelector("[role=status]")?.textContent ?? "";
/** Inside the page, where nothing is pressable: where its keys are its own. */
const card = () => document.querySelector<HTMLElement>("[data-categorize-card]")!;
const categoryOf = async (id: string) => (await getDocument<Transaction>(id))?.categoryId;

describe("the Transaction shown", () => {
  it("is the newest waiting, with its payee, amount, day, Account, note and why a Category is suggested", async () => {
    await inbox();
    const card = document.querySelector("[data-categorize-card]")!.textContent!;
    expect(card).toContain(formatCents(1_250));
    expect(card).toContain("Checking");
    expect(card).toContain("croissants");
    expect(card).toMatch(/Food, from history: a Transaction from this or a similar payee went there/);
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

  it("is what the suggested Category and the Categories say they are for, so a screen reader hears which Transaction is next", async () => {
    await inbox();
    const describedBy = (el: Element | null) => (el?.getAttribute("aria-describedby") ?? "").split(" ").map((id) => document.getElementById(id)?.textContent ?? "").join(" ");
    for (const el of [choices()[0]!, categoriesGroup()]) {
      expect(describedBy(el)).toContain("Bakery");
      expect(describedBy(el)).toContain(formatCents(1_250));
      expect(describedBy(el)).toContain(formatHuman("2026-03-20"));
    }
    await click(choices()[0]!);
    await until(() => shownPayee() === "Cinema");
    expect(describedBy(categoriesGroup())).toContain("Cinema");
  });

  it("says when the payee is set to never", async () => {
    await putDocument({ type: "ledger_rule", title: "", match: "bakery", mode: "contains", kind: "both", categoryId: "", never: true } as never);
    await inbox();
    expect(document.querySelector("[data-categorize-card]")!.textContent).toMatch(/never/i);
    expect(choices()[0]!.textContent).not.toMatch(/suggested/i);
  });
});

describe("a pick", () => {
  it("files the Transaction and shows the next, with keyboard focus on its Categories (none is suggested) and the result read out", async () => {
    const { bakery, food } = await inbox();
    await click(choices()[0]!);
    expect(await until(() => shownPayee() === "Cinema")).toBe(true);
    expect(await categoryOf(bakery)).toBe(food);
    expect(status()).toMatch(/Filed Bakery under Food/);
    expect(document.activeElement).toBe(categoriesGroup());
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

  it("whose Undo fails says so, and the Transaction keeps its Category", async () => {
    const { bakery, food } = await inbox();
    await click(choices()[0]!);
    await until(() => shownPayee() === "Cinema");
    saves.failNext = true;
    await click(control("Undo", "button"));
    expect(await until(() => /Couldn't undo: Bakery keeps its Category/.test(status()))).toBe(true);
    expect(await categoryOf(bakery)).toBe(food);
    expect(shownPayee()).toBe("Cinema");
  });

  it("whose Undo fails keeps Undo, focused, to try again", async () => {
    await inbox();
    await click(choices()[0]!);
    await until(() => shownPayee() === "Cinema");
    saves.failNext = true;
    control("Undo", "button").focus();
    await click(control("Undo", "button"));
    await until(() => /Couldn't undo/.test(status()));
    expect(document.activeElement).toBe(control("Undo", "button"));
    await click(control("Undo", "button"));
    expect(await until(() => shownPayee() === "Bakery")).toBe(true);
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

  it("that fails puts keyboard focus back on the Transaction's choices, to try again", async () => {
    await inbox();
    control("Skip", "button").focus();
    saves.failNext = true;
    await press("1");
    await until(() => /Couldn't file Bakery/.test(status()));
    expect(await until(() => document.activeElement === choices()[0])).toBe(true);
  });
});

describe("Skip", () => {
  it("leaves it waiting and shows the next, focused; once the rest are filed it comes round again", async () => {
    const { bakery } = await inbox();
    await click(control("Skip", "button"));
    expect(await until(() => shownPayee() === "Cinema")).toBe(true);
    expect(status()).toMatch(/Skipped Bakery/);
    expect(document.activeElement).toBe(categoriesGroup());
    expect(document.body.textContent).toContain("3 waiting");
    await click(choices()[0]!);
    await until(() => shownPayee() === "Garage");
    await click(choices()[0]!);
    expect(await until(() => shownPayee() === "Bakery")).toBe(true);
    expect(await categoryOf(bakery)).toBe("");
  });
});

describe("the result line", () => {
  it("reads out each result, even one worded as the last was: it is new text in the line", async () => {
    await seed(account, expense("Food"), spend("Bakery", "2026-03-20", 1_250));
    await showWithToasts(<CategorizeScreen />);
    await until(() => shownPayee() === "Bakery");
    await click(control("Skip", "button"));
    await until(() => /Skipped Bakery/.test(status()));
    const first = document.querySelector("[role=status]")!.firstElementChild;
    await click(control("Skip", "button"));
    await settle(50);
    const second = document.querySelector("[role=status]")!.firstElementChild;
    expect(second?.textContent).toBe(first?.textContent);
    expect(second).not.toBe(first);
    expect(second?.isConnected && !first?.isConnected).toBe(true);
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
    expect(await until(() => emptyImport() !== undefined)).toBe(true);
    await click(emptyImport()!);
    expect(await until(() => document.body.textContent!.includes("Import into Checking"))).toBe(true);
  });

  it("with no Categories yet, offers New category", async () => {
    await seed(account, spend("Bakery", "2026-03-20", 1_250));
    await showWithToasts(<CategorizeScreen />);
    await until(() => shownPayee() === "Bakery");
    expect(await until(() => has("New category", "button"))).toBe(true);
  });

  it("once New category has made one, keyboard focus goes to the Categories, not the page", async () => {
    await seed(account, spend("Bakery", "2026-03-20", 1_250));
    await showWithToasts(<CategorizeScreen />);
    await until(() => has("New category", "button"));
    control("New category", "button").focus();
    await click(control("New category", "button"));
    await fill("Name", "Food");
    await click(control("Add category", "button"));
    expect(await until(() => choices().length === 1)).toBe(true);
    expect(await until(() => document.activeElement === categoriesGroup())).toBe(true);
  });

  it("once Import brings Transactions, keyboard focus goes to the one shown, not the page", async () => {
    await seed(account, expense("Food"));
    await showWithToasts(<CategorizeScreen />);
    await until(() => emptyImport() !== undefined);
    emptyImport()!.focus();
    await click(emptyImport()!);
    await until(() => has("Cancel", "button"));
    // The import itself is the Import dialog's; what it brings lands in the ledger.
    const [accountId] = (await documentsOf("ledger_account")).map((d) => d.id);
    await act(async () => void (await putDocument({ title: "", body: "", ...spend("Bakery", "2026-03-20", 1_250), accountId } as never)));
    await until(() => shownPayee() === "Bakery");
    // Arriving under the dialog, it leaves the focus there.
    expect(document.activeElement?.closest("[role=dialog]")).not.toBeNull();
    await click(control("Cancel", "button"));
    expect(await until(() => shownPayee() === "Bakery")).toBe(true);
    expect(await until(() => document.activeElement === categoriesGroup())).toBe(true);
  });
});

const importButtons = () => [...document.querySelectorAll<HTMLElement>("button")].filter((b) => b.textContent?.trim() === "Import statement");
/** The one the empty state offers. */
const emptyImport = () => importButtons().find((b) => b.closest("[data-categorize-empty]"));
const headerImport = () => importButtons().find((b) => !b.closest("[data-categorize-empty]"));

describe("Import statement (spec #952)", () => {
  it("is at the top on the desk, and asks which Account", async () => {
    await seed(account, { ...account, title: "Savings" }, expense("Food"), spend("Bakery", "2026-03-20", 1_250));
    await showWithToasts(<CategorizeScreen />);
    await until(() => shownPayee() === "Bakery");
    expect(importButtons()).toHaveLength(1);
    headerImport()!.focus();
    await click(headerImport()!);
    expect(await until(() => document.body.textContent!.includes("Which Account"))).toBe(true);
    await click(control("Cancel", "button"));
    expect(await until(() => document.activeElement === headerImport())).toBe(true);
  });

  it("is not at the top on a phone, but still offered with nothing waiting", async () => {
    const desk = window.matchMedia;
    window.matchMedia = ((q: string) => ({ matches: q.includes("max-width"), media: q, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
    try {
      await seed(account, expense("Food"), spend("Bakery", "2026-03-20", 1_250));
      await showWithToasts(<CategorizeScreen />);
      await until(() => shownPayee() === "Bakery");
      expect(importButtons()).toHaveLength(0);
      await click(choices()[0]!);
      expect(await until(() => emptyImport() !== undefined)).toBe(true);
      expect(importButtons()).toHaveLength(1);
    } finally {
      window.matchMedia = desk;
    }
  });
});

const rules = async () => (await documentsOf("ledger_rule")) as unknown as { match: string; categoryId: string }[];
const always = () => document.querySelector<HTMLElement>("[data-categorize-always] [role=checkbox]");
const autoButton = () => control(/^Auto-categorize/, "button");

describe("Always for this payee", () => {
  it("starts off, and a pick with it on also makes the rule pinning would; the next Transaction starts off again", async () => {
    const { bakery, food } = await inbox();
    expect(always()!.getAttribute("aria-checked")).toBe("false");
    await click(always()!);
    await click(choices()[0]!);
    expect(await until(() => shownPayee() === "Cinema")).toBe(true);
    expect(await categoryOf(bakery)).toBe(food);
    expect(await rules()).toMatchObject([{ match: "Bakery", mode: "contains", categoryId: food, never: false }]);
    expect(status()).toMatch(/Filed Bakery under Food.*always/i);
    expect(always()!.getAttribute("aria-checked")).toBe("false");
  });

  it("makes no rule when left off", async () => {
    await inbox();
    await click(choices()[0]!);
    await until(() => shownPayee() === "Cinema");
    expect(await rules()).toEqual([]);
  });

  it("is undone with the filing: Undo removes the rule too", async () => {
    const { bakery } = await inbox();
    await click(always()!);
    await click(choices()[0]!);
    // The next one shows as the filing lands; Undo once the rule is made too.
    await until(() => has("Undo", "button"));
    await click(control("Undo", "button"));
    expect(await until(() => shownPayee() === "Bakery")).toBe(true);
    expect(await until(async () => (await rules()).length === 0)).toBe(true);
    expect(await categoryOf(bakery)).toBe("");
    expect(always()!.getAttribute("aria-checked")).toBe("false");
  });

  it("says so when Undo can't remove the rule, and the Transaction is still back", async () => {
    const { bakery } = await inbox();
    await click(always()!);
    await click(choices()[0]!);
    await until(() => has("Undo", "button"));
    saves.failRule = true;
    try {
      await click(control("Undo", "button"));
      expect(await until(() => /Its rule couldn't be removed: delete it in Rules/.test(status()))).toBe(true);
      expect(status()).toMatch(/Bakery is back, uncategorized/);
      expect(await categoryOf(bakery)).toBe("");
      expect(await rules()).toHaveLength(1);
    } finally {
      saves.failRule = false;
    }
  });

  it("whose rule is refused says so, and the Transaction stays filed", async () => {
    // The payee's rule already points at a Category that is gone: nothing is suggested, and a second rule of that text is refused.
    await putDocument({ type: "ledger_rule", title: "Bakery", match: "Bakery", mode: "contains", kind: "expense", categoryId: "gone", never: false } as never);
    const { bakery, food } = await inbox();
    await click(always()!);
    await click(choices().find((c) => c.textContent!.startsWith("Food"))!);
    expect(await until(() => /already has a rule/.test(status()))).toBe(true);
    expect(status()).toMatch(/Filed Bakery under Food/);
    expect(await categoryOf(bakery)).toBe(food);
    expect(await rules()).toHaveLength(1);
    await click(control("Undo", "button"));
    await until(() => shownPayee() === "Bakery");
    expect(await rules()).toHaveLength(1);
  });

  it("is not offered for a Transaction with no payee", async () => {
    await seed(account, expense("Food"), spend("", "2026-03-20", 500));
    await showWithToasts(<CategorizeScreen />);
    await until(() => choices().length === 1);
    expect(always()).toBeNull();
  });
});

describe("Auto-categorize", () => {
  it("says how many it can file, not counting never-ruled payees or those with nothing to go on", async () => {
    await putDocument({ type: "ledger_rule", title: "", match: "cinema", mode: "contains", kind: "both", categoryId: "", never: true } as never);
    await inbox();
    expect(autoButton().textContent).toContain("(1)");
  });

  it("files those, shows what still waits with keyboard focus on it, and reads out the result", async () => {
    await putDocument({ type: "ledger_rule", title: "", match: "cinema", mode: "contains", kind: "both", categoryId: "", never: true } as never);
    const { bakery, cinema, food } = await inbox();
    await click(autoButton());
    expect(await until(() => shownPayee() === "Cinema")).toBe(true);
    expect(await categoryOf(bakery)).toBe(food);
    expect(await categoryOf(cinema)).toBe("");
    expect(status()).toBe("Categorized 1 of 3 — 1 left alone by a never rule");
    expect(document.body.textContent).toContain("2 waiting");
    // Cinema has no suggestion: the Categories as a group take the focus.
    expect(document.activeElement?.getAttribute("aria-label")).toBe("Categories");
    expect(autoButton().textContent).toContain("(0)");
  });

  it("with nothing to go on says so, and focus goes to the Transaction shown", async () => {
    await seed(account, expense("Food"), spend("Garage", "2026-03-10", 9_000));
    await showWithToasts(<CategorizeScreen />);
    await until(() => choices().length === 1);
    await click(autoButton());
    expect(await until(() => /Nothing to go on/.test(status()))).toBe(true);
    expect(document.activeElement?.getAttribute("aria-label")).toBe("Categories");
  });

  it("that stops part way says how far it got", async () => {
    const { cinema } = await inbox();
    await putDocument({ type: "ledger_rule", title: "", match: "cinema", mode: "contains", kind: "both", categoryId: "x", never: false } as never);
    await settle(50);
    saves.fail = cinema;
    await click(autoButton());
    expect(await until(() => /Auto-categorize stopped after 1 of 3: offline/.test(status()))).toBe(true);
    expect(shownPayee()).toBe("Cinema");
    saves.fail = "";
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
    expect(await until(() => document.activeElement === categoriesGroup())).toBe(true);
  });

  it("drops a Transaction given a Category in Edit, and moves focus on to the next one", async () => {
    const { bakery, food } = await inbox();
    await click(control("Edit", "button"));
    await choose("Category", "Food");
    await click(control("Save", "button"));
    expect(await until(() => shownPayee() === "Cinema")).toBe(true);
    expect(await categoryOf(bakery)).toBe(food);
    expect(await until(() => document.activeElement === categoriesGroup())).toBe(true);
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

  it("shows the one chosen, in place, with focus where Enter takes the suggestion or presses nothing; after it comes the newest waiting", async () => {
    const { garage, fun } = await inbox();
    await click(rows()[2]!);
    expect(await until(() => shownPayee() === "Garage")).toBe(true);
    expect(marked()).toEqual([expect.stringMatching(/^Garage/)]);
    expect(rows().map((r) => r.textContent![0])).toEqual(["B", "C", "G"]);
    // No suggestion for the Garage: the Categories as a group.
    expect(document.activeElement).toBe(categoriesGroup());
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

/** Press `key` where the keyboard is (or on `on`); whether the browser would still do what it does with it. */
async function press(key: string, init: KeyboardEventInit = {}, on: Element = document.activeElement ?? document.body): Promise<boolean> {
  let left = true;
  await act(async () => void (left = on.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...init }))));
  await settle();
  return left;
}

describe("from the keyboard", () => {
  it("has focus on arrival, on the suggested Category, so the keys work at once", async () => {
    const { bakery, fun } = await inbox();
    expect(await until(() => document.activeElement === choices()[0])).toBe(true);
    await press("1");
    expect(await until(async () => (await categoryOf(bakery)) === fun)).toBe(true);
  });

  it("after a digit, puts focus on the next Transaction's own Categories, so a screen reader reads which one it is", async () => {
    await inbox();
    await press("Enter", {}, card());
    await until(() => shownPayee() === "Cinema");
    const cinemas = categoriesGroup();
    expect(document.activeElement).toBe(cinemas);
    // The Garage has no suggestion either: focus lands on a group of its own, which a screen reader announces.
    await press("1");
    expect(await until(() => shownPayee() === "Garage")).toBe(true);
    expect(await until(() => document.activeElement === categoriesGroup())).toBe(true);
    expect(categoriesGroup()).not.toBe(cinemas);
  });

  it("Enter takes the suggestion", async () => {
    const { bakery, food } = await inbox();
    await press("Enter", {}, card());
    expect(await until(() => shownPayee() === "Cinema")).toBe(true);
    expect(await categoryOf(bakery)).toBe(food);
    expect(status()).toMatch(/Filed Bakery under Food/);
  });

  it("1 picks the first Category after the suggestion", async () => {
    const { bakery, fun } = await inbox();
    await press("1");
    expect(await until(() => shownPayee() === "Cinema")).toBe(true);
    expect(await categoryOf(bakery)).toBe(fun);
  });

  it("S skips", async () => {
    const { bakery } = await inbox();
    await press("s");
    expect(await until(() => shownPayee() === "Cinema")).toBe(true);
    expect(status()).toMatch(/Skipped Bakery/);
    expect(await categoryOf(bakery)).toBe("");
  });

  /** Nothing was filed and nothing moved on. */
  async function untouched(bakery: string) {
    await settle(50);
    expect(shownPayee()).toBe("Bakery");
    expect(await categoryOf(bakery)).toBe("");
    expect(status()).toBe("");
  }

  /** Put `html` outside Categorize, as a portal or the shell would, or inside it (`into`). */
  function add(html: string, into: Element = document.body): HTMLElement {
    const holder = into.appendChild(document.createElement("div"));
    holder.innerHTML = html;
    return holder.firstElementChild as HTMLElement;
  }

  const KEYS = ["Enter", "1", "s"];

  it.each([
    ["a field", "<input />"],
    ["a text area", "<textarea></textarea>"],
    ["a select", "<select></select>"],
    ["an editor", '<div contenteditable="true" tabindex="0"></div>'],
  ])("does nothing while you type in %s", async (_, html) => {
    const { bakery } = await inbox();
    const field = add(html, card());
    for (const key of KEYS) expect(await press(key, {}, field)).toBe(true);
    await untouched(bakery);
  });

  it.each(["dialog", "alertdialog", "menu"])("does nothing with a %s open, as the palette is a dialog", async (role) => {
    const { bakery } = await inbox();
    add(`<div role="${role}"></div>`);
    for (const key of KEYS) expect(await press(key)).toBe(true);
    await untouched(bakery);
  });

  it.each(["ctrlKey", "altKey", "metaKey"])("does nothing with %s held", async (held) => {
    const { bakery } = await inbox();
    for (const key of KEYS) expect(await press(key, { [held]: true })).toBe(true);
    await untouched(bakery);
  });

  it("does nothing for a key held down, or one something else took", async () => {
    const { bakery } = await inbox();
    for (const key of KEYS) await press(key, { repeat: true });
    const taken = add("<div></div>", card());
    taken.addEventListener("keydown", (e) => e.preventDefault());
    for (const key of KEYS) await press(key, {}, taken);
    await untouched(bakery);
  });

  it("does nothing when another Window is the front one, or its own is covered or under a full-screen page", async () => {
    // The shell's Window and the Hub around it (ADR 0133), as they mark themselves.
    const { bakery, food } = await inbox((screen) => (
      <div data-hub>
        <section data-window="module:money">{screen}</section>
      </div>
    ));
    const hub = document.querySelector("[data-hub]")!;
    const win = document.querySelector("[data-window]")!;
    for (const key of KEYS) expect(await press(key)).toBe(true);
    await untouched(bakery);
    win.setAttribute("data-front", "");
    hub.setAttribute("inert", "");
    for (const key of KEYS) expect(await press(key)).toBe(true);
    await untouched(bakery);
    hub.removeAttribute("inert");
    await press("Enter", {}, card());
    expect(await until(async () => (await categoryOf(bakery)) === food)).toBe(true);
  });

  it("does nothing while keyboard focus is outside the page, as on Money's places or the page body", async () => {
    const { bakery } = await inbox();
    const outside = add("<button>Places</button>");
    outside.focus();
    for (const key of KEYS) expect(await press(key)).toBe(true);
    for (const key of KEYS) expect(await press(key, {}, document.body)).toBe(true);
    await untouched(bakery);
  });

  it("leaves Enter to a focused button, which presses that button and nothing else", async () => {
    const { bakery } = await inbox();
    const skip = control("Skip", "button");
    skip.focus();
    expect(await press("Enter")).toBe(true);
    await untouched(bakery);
  });

  it("picks among the first nine after the suggestion, however many Categories there are", async () => {
    const names = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K"];
    const ids = await seed(account, ...names.map((n) => expense(n)), spend("Bakery", "2026-02-01", 500, "$11"), spend("Bakery", "2026-03-20", 1_250));
    await showWithToasts(<CategorizeScreen />);
    await until(() => shownPayee() === "Bakery");
    // K is suggested; A to I are 1 to 9, and J has no key.
    expect(choices().map((c) => c.getAttribute("aria-keyshortcuts"))).toEqual(["Enter", "1", "2", "3", "4", "5", "6", "7", "8", "9", null]);
    expect(await untilFocused()).toBe(true);
    expect(await press("0")).toBe(true);
    await press("9");
    expect(await until(async () => (await categoryOf(ids[13]!)) === ids[9])).toBe(true);
  });

  it("does nothing on Enter when there is no suggestion: keyboard focus is on the Categories, not on one of them", async () => {
    const { cinema, food } = await inbox();
    await press("Enter", {}, card());
    await until(() => shownPayee() === "Cinema");
    expect(document.activeElement?.getAttribute("aria-label")).toBe("Categories");
    await press("Enter");
    await settle(50);
    expect(shownPayee()).toBe("Cinema");
    expect(await categoryOf(cinema)).toBe("");
    // With none suggested, 1 is the first Category.
    await press("1");
    expect(await until(async () => (await categoryOf(cinema)) === food)).toBe(true);
  });

  it("reads the digit off the key's place where the layout types something else there (AZERTY)", async () => {
    const { bakery, fun } = await inbox();
    await press("&", { code: "Digit1" });
    expect(await until(async () => (await categoryOf(bakery)) === fun)).toBe(true);
  });

  it("does nothing for a digit typed with Shift, or a key that is part of a composition", async () => {
    const { bakery } = await inbox();
    expect(await press("!", { code: "Digit1", shiftKey: true })).toBe(true);
    for (const key of KEYS) expect(await press(key, { isComposing: true }, card())).toBe(true);
    await untouched(bakery);
  });

  it("shows the keys, without changing what the buttons are called", async () => {
    await inbox();
    const hints = () => [...document.querySelectorAll("kbd")].map((k) => k.textContent);
    expect(hints()).toEqual(["Enter", "1", "S"]);
    expect(control("Skip", "button").getAttribute("aria-keyshortcuts")).toBe("S");
  });

  it("on a phone, shows no keys and takes none", async () => {
    const wide = window.matchMedia;
    window.matchMedia = (query: string) => ({ ...wide(query), matches: query.includes("max-width") }) as MediaQueryList;
    try {
      const { bakery } = await inbox();
      expect(document.querySelector("kbd")).toBeNull();
      expect(document.querySelector("[aria-keyshortcuts]")).toBeNull();
      for (const key of KEYS) expect(await press(key)).toBe(true);
      await untouched(bakery);
    } finally {
      window.matchMedia = wide;
    }
  });
});

describe("a Transaction arriving late, from an import, a sync or Claude", () => {
  /** Categorize with nothing waiting, in `wrap`; then a Transaction lands. */
  async function empty(wrap = (screen: ReactElement) => screen) {
    await seed(account, expense("Food"));
    await showWithToasts(wrap(<CategorizeScreen />));
    await until(() => /Nothing imported yet/.test(document.body.textContent!));
  }
  async function arrives() {
    const [accountId] = (await documentsOf("ledger_account")).map((d) => d.id);
    await act(async () => void (await putDocument({ title: "", body: "", ...spend("Bakery", "2026-03-20", 1_250), accountId } as never)));
    await until(() => shownPayee() === "Bakery");
    await settle(50);
  }
  const inWindow = (front: boolean) => (screen: ReactElement) => (
    <section data-window="module:money" data-front={front ? "" : undefined}>
      <nav>
        <button>Places</button>
      </nav>
      {screen}
    </section>
  );

  it("takes focus when nothing else holds it", async () => {
    await empty();
    (document.activeElement as HTMLElement | null)?.blur();
    await arrives();
    expect(document.activeElement).toBe(categoriesGroup());
  });

  it("takes focus once its Categories load, when the Transactions come first", async () => {
    await seed(account, spend("Bakery", "2026-03-20", 1_250));
    await showWithToasts(<CategorizeScreen />);
    await until(() => shownPayee() === "Bakery");
    (document.activeElement as HTMLElement | null)?.blur();
    await act(async () => void (await putDocument({ body: "", ...expense("Food") } as never)));
    expect(await until(() => choices().length === 1)).toBe(true);
    expect(await until(() => document.activeElement === categoriesGroup())).toBe(true);
  });

  it("takes focus from its own Window's places", async () => {
    await empty(inWindow(true));
    control("Places", "button").focus();
    await arrives();
    expect(document.activeElement).toBe(categoriesGroup());
  });

  it("leaves focus in a field outside the page where it is", async () => {
    await empty(inWindow(true));
    const field = document.body.appendChild(document.createElement("input"));
    field.focus();
    await arrives();
    expect(document.activeElement).toBe(field);
  });

  it("leaves focus alone when its Window is not the front one", async () => {
    await empty(inWindow(false));
    (document.activeElement as HTMLElement | null)?.blur();
    await arrives();
    expect(document.querySelector("[data-window]")!.contains(document.activeElement)).toBe(false);
  });

  it("leaves focus alone under a dialog, a menu or the palette opened elsewhere", async () => {
    await empty();
    const menu = document.body.appendChild(document.createElement("div"));
    menu.setAttribute("role", "menu");
    (document.activeElement as HTMLElement | null)?.blur();
    await arrives();
    expect(document.activeElement).not.toBe(categoriesGroup());
  });
});

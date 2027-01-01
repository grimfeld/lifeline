// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { act } from "react";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { documentsTable, putDocument, todayStr } from "@lifeline/core";
import { DocumentTitleScope } from "@lifeline/ui";
import { click, control, has, peekTests, showWithToasts, until } from "@lifeline/parts/testing";
import { ledgerApp } from "../index";
import { formatCents } from "../domain/money";
import { monthAdd, thisMonth } from "../domain/derive";
import { BudgetScreen } from "./BudgetScreen";

/**
 * Targets, the Budget with a pad (spec #951): choose a Category, key its
 * Target in, watch its bar and what is left move, then set it for the month
 * shown. The live Target's sums are `derive.test.ts`'s.
 */
peekTests([ledgerApp]);

/** Text with its whitespace removed, so a locale's (narrow) no-break spaces don't matter. */
const squash = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, "");
const eur = (cents: number) => squash(formatCents(cents));
const month = thisMonth(todayStr());

function categoryDoc(title: string, partial: Record<string, unknown> = {}) {
  return { type: "ledger_category", title, kind: "expense", group: "", target: 0, accumulating: false, ...partial };
}
async function spent(categoryId: string, amount: number, date = todayStr()) {
  await putDocument({ type: "ledger_transaction", title: "", kind: "expense", date, amount, accountId: "", fromAccountId: "", toAccountId: "", categoryId, payee: "", note: "", importId: "" } as never);
}
async function allocations() {
  return (await documentsTable().toArray()).filter((d) => d.type === "ledger_allocation" && !d.deleted) as unknown as { categoryId: string; month: string; amount: number }[];
}

const row = (name: string) => [...document.querySelectorAll("[data-target-row]")].find((r) => r.querySelector("[data-target-name]")?.textContent?.includes(name))!;
const left = (name: string) => squash(row(name).querySelector("[data-target-left]")?.textContent);
const of = (name: string) => squash(row(name).querySelector("[data-target-of]")?.textContent);
const bar = (name: string) => row(name).querySelector<HTMLElement>("[data-target-bar]")!.style.width;
const pad = () => document.querySelector("[data-pad]")!;
const amount = () => squash(pad().querySelector("[data-pad-amount]")!.textContent);
const key = async (...keys: string[]) => {
  for (const k of keys) await click([...pad().querySelectorAll("button")].find((b) => (b.getAttribute("aria-label") ?? b.textContent?.trim()) === k)!);
};
const choose = async (name: string) => click(row(name).querySelector<HTMLElement>("button[data-target-choose]")!);
const toasts = () => document.querySelector("[data-sonner-toaster]")?.textContent ?? "";
const buttonNamed = (re: RegExp) => [...document.querySelectorAll<HTMLButtonElement>("button")].find((b) => re.test(b.textContent?.replace(/\s+/g, " ").trim() ?? ""));

/** Targets, once its Categories have drawn (with `empty`, once it has drawn with none); `inView` and `inWindow` put it in a desk Window, in front or not. */
async function drawn({ empty = false, inView = true, inWindow = false } = {}) {
  const screen = (
    <DocumentTitleScope value={inView}>
      <BudgetScreen />
    </DocumentTitleScope>
  );
  await showWithToasts(inWindow ? <div data-window tabIndex={-1}>{screen}</div> : screen);
  await until(() => !!document.querySelector(empty ? "[data-slot=empty-state]" : "[data-target-row]"));
}

describe("Targets", () => {
  it("reads Targets as its page heading", async () => {
    await putDocument(categoryDoc("Food", { target: 40_000 }));
    await drawn();
    expect(document.querySelector("h1")?.textContent).toBe("Targets");
  });

  it("has Import statement at the top on the desk, which imports into the only Account", async () => {
    await putDocument(categoryDoc("Food", { target: 40_000 }));
    await putDocument({ type: "ledger_account", title: "Checking", flavor: "checking", openingBalance: 0, archived: false, importMapping: null } as never);
    await drawn();
    await click(buttonNamed(/^Import statement$/)!);
    expect(await until(() => document.body.textContent!.includes("Import into Checking"))).toBe(true);
  });

  it("puts a chosen Category's Target on the pad, and keying an amount moves its bar and what is left at once, saving nothing", async () => {
    const food = await putDocument(categoryDoc("Food", { target: 40_000 }));
    await putDocument(categoryDoc("Fun", { target: 10_000 }));
    await spent(food.id, 30_000);
    await drawn();
    expect(left("Food")).toBe(eur(10_000));
    expect(bar("Food")).toBe("75%");

    await choose("Food");
    expect(amount()).toBe(eur(40_000));
    await key("5", "0", "0", "00");
    expect(amount()).toBe(eur(50_000));
    expect(left("Food")).toBe(eur(20_000));
    expect(of("Food")).toBe(squash(`of ${formatCents(50_000)}`));
    expect(bar("Food")).toBe("60%");
    // The Target it had, beside what is keyed in.
    expect(squash(pad().textContent)).toContain(squash(`Was ${formatCents(40_000)}`));
    // No other Category moves.
    expect(left("Fun")).toBe(eur(10_000));
    expect(await allocations()).toEqual([]);
  });

  it("moves a pot's balance as the amount is keyed in", async () => {
    await putDocument(categoryDoc("Holiday", { target: 10_000, accumulating: true }));
    await drawn();
    expect(left("Holiday")).toBe(eur(10_000));
    await choose("Holiday");
    await key("2", "5", "00");
    expect(left("Holiday")).toBe(eur(2_500));
  });

  it("sets the keyed Target for the month shown only, with a button naming that month", async () => {
    const food = await putDocument(categoryDoc("Food", { target: 40_000 }));
    await drawn();
    await choose("Food");
    await key("6", "00", "00");
    const monthName = new Date(`${month}-15T12:00:00Z`).toLocaleDateString(undefined, { month: "long", timeZone: "UTC" });
    const set = buttonNamed(new RegExp(`^Set for ${monthName}$`))!;
    expect(set).toBeTruthy();
    await click(set);
    expect(await until(async () => (await allocations()).length === 1)).toBe(true);
    expect(await allocations()).toEqual([expect.objectContaining({ categoryId: food.id, month, amount: 60_000 })]);
    // The row redraws from the stored Target a moment after the write.
    expect(await until(() => of("Food") === squash(`of ${formatCents(60_000)}`))).toBe(true);
    expect(row("Food").textContent).toContain("this month only");
    expect(squash(toasts())).toContain(squash(`Food: ${formatCents(60_000)}`));
  });

  it("drops what is keyed in when the month changes, even paging back", async () => {
    await putDocument(categoryDoc("Food", { target: 40_000 }));
    await drawn();
    await choose("Food");
    await key("5", "00");
    await click(control("Next month", "button"));
    await click(control("Previous month", "button"));
    expect(amount()).toBe(eur(40_000));
    expect(buttonNamed(/^Set for /)!.disabled).toBe(true);
  });

  it("keeps what is keyed in when the chosen Category is chosen again", async () => {
    await putDocument(categoryDoc("Food", { target: 40_000 }));
    await drawn();
    await choose("Food");
    await key("5", "00");
    await choose("Food");
    expect(amount()).toBe(eur(500));
    expect(row("Food").querySelector("[data-target-choose]")!.getAttribute("aria-current")).toBe("true");
  });

  it("names the month the arrows reach, and sets that month's", async () => {
    const food = await putDocument(categoryDoc("Food", { target: 40_000 }));
    await drawn();
    await click(control("Next month", "button"));
    await choose("Food");
    await key("1", "00", "00");
    await click(buttonNamed(/^Set for /)!);
    expect(await until(async () => (await allocations()).length === 1)).toBe(true);
    expect(await allocations()).toEqual([expect.objectContaining({ categoryId: food.id, month: monthAdd(month, 1), amount: 10_000 })]);
  });

  it("with nothing keyed in, Set does nothing; a keyed 0 is a Target of zero for the month", async () => {
    const food = await putDocument(categoryDoc("Food", { target: 40_000 }));
    await drawn();
    await choose("Food");
    const set = buttonNamed(/^Set for /)!;
    expect(set.disabled).toBe(true);
    await key("0");
    expect(set.disabled).toBe(false);
    await click(set);
    expect(await until(async () => (await allocations()).length === 1)).toBe(true);
    expect(await allocations()).toEqual([expect.objectContaining({ categoryId: food.id, month, amount: 0 })]);
  });

  it("Usual removes the month's own Target, back to the standing one", async () => {
    const food = await putDocument(categoryDoc("Food", { target: 40_000 }));
    await putDocument({ type: "ledger_allocation", title: "", categoryId: food.id, month, amount: 60_000 } as never);
    await drawn();
    expect(of("Food")).toBe(squash(`of ${formatCents(60_000)}`));
    await choose("Food");
    await click(buttonNamed(/^Usual$/)!);
    expect(await until(async () => (await allocations()).length === 0)).toBe(true);
    expect(await until(() => of("Food") === squash(`of ${formatCents(40_000)}`))).toBe(true);
    expect(row("Food").textContent).not.toContain("this month only");
  });

  it("says so when the Target can't be saved, and keeps what was keyed in", async () => {
    await putDocument(categoryDoc("Food", { target: 40_000 }));
    await drawn();
    await choose("Food");
    await key("7", "00");
    const failing = vi.spyOn(IDBObjectStore.prototype, "put").mockImplementation(() => {
      throw new DOMException("The disk is full", "QuotaExceededError");
    });
    try {
      await click(buttonNamed(/^Set for /)!);
      await until(() => toasts().includes("wasn't set"));
    } finally {
      failing.mockRestore();
    }
    expect(toasts()).toContain("wasn't set");
    expect(amount()).toBe(eur(700));
    expect(await allocations()).toEqual([]);
  });

  it("offers Edit, which opens the chosen Category's editor, and its Transactions one tap away", async () => {
    const food = await putDocument(categoryDoc("Food", { target: 40_000 }));
    await drawn();
    expect(has("Edit", "button")).toBe(false);
    await choose("Food");
    await click(control("Edit Food", "button"));
    expect(await until(() => !!document.querySelector('[role="dialog"]'))).toBe(true);
    expect((document.querySelector<HTMLInputElement>('[role="dialog"] input')!).value).toBe("Food");
    expect(row("Food").querySelector("a[data-target-transactions]")?.getAttribute("href")).toBe(`/app/ledger?category=${food.id}`);
  });

  it("opens an income Category's editor rather than the pad, and keeps New category", async () => {
    await putDocument(categoryDoc("Salary", { kind: "income" }));
    await putDocument(categoryDoc("Food", { target: 40_000 }));
    await drawn();
    expect(buttonNamed(/New category/)).toBeTruthy();
    await click([...document.querySelectorAll<HTMLElement>("button")].find((b) => b.textContent?.includes("Salary"))!);
    expect(await until(() => !!document.querySelector('[role="dialog"]'))).toBe(true);
    expect((document.querySelector<HTMLInputElement>('[role="dialog"] input')!).value).toBe("Salary");
  });

  const figure = (name: string) => squash([...document.querySelectorAll("[data-target-totals] > div")].find((d) => d.querySelector("dt")?.textContent === name)?.querySelector("dd")?.textContent);

  it("gives the month's income, spending, Targets and what is over at the top, moving with what is keyed in", async () => {
    const food = await putDocument(categoryDoc("Food", { target: 40_000 }));
    await putDocument(categoryDoc("Fun", { target: 10_000 }));
    await spent(food.id, 30_000);
    await spent("", 700);
    await putDocument({ type: "ledger_transaction", title: "", kind: "income", date: todayStr(), amount: 250_000, accountId: "", fromAccountId: "", toAccountId: "", categoryId: "", payee: "", note: "", importId: "" } as never);
    await drawn();
    expect(figure("Income")).toBe(eur(250_000));
    expect(figure("Spent")).toBe(eur(30_700));
    expect(figure("Targets")).toBe(eur(50_000));
    expect(figure("Over")).toBe(eur(0));
    await choose("Food");
    await key("2", "00", "00");
    expect(figure("Targets")).toBe(eur(30_000));
    expect(figure("Over")).toBe(eur(10_000));

    await click(control("Next month", "button"));
    expect(figure("Spent")).toBe(eur(0));
    expect(figure("Income")).toBe(eur(0));
  });

  it("Spent and Average put their amount on the pad and move the bar, saving nothing until Set", async () => {
    const food = await putDocument(categoryDoc("Food", { target: 40_000 }));
    await spent(food.id, 30_050);
    await spent(food.id, 10_000, `${monthAdd(month, -1)}-10`);
    await drawn();
    await choose("Food");
    await click(buttonNamed(/^Spent /)!);
    expect(amount()).toBe(eur(30_050));
    expect(bar("Food")).toBe("100%");
    expect(left("Food")).toBe(eur(0));
    await click(buttonNamed(/^Average /)!);
    expect(amount()).toBe(eur(10_000));
    expect(left("Food")).toBe(eur(20_050));
    expect(await allocations()).toEqual([]);
    await click(buttonNamed(/^Set for /)!);
    expect(await until(async () => (await allocations()).length === 1)).toBe(true);
    expect(await allocations()).toEqual([expect.objectContaining({ categoryId: food.id, month, amount: 10_000 })]);
  });

  it("leaves Spent and Average out when they are zero", async () => {
    await putDocument(categoryDoc("Food", { target: 40_000 }));
    await drawn();
    await choose("Food");
    expect(buttonNamed(/^Spent /)).toBeUndefined();
    expect(buttonNamed(/^Average /)).toBeUndefined();
  });

  it("leads uncategorized spending to Categorize", async () => {
    await putDocument(categoryDoc("Food", { target: 40_000 }));
    await spent("", 700);
    await drawn();
    const link = document.querySelector("a[data-target-uncategorized]")!;
    expect(link.getAttribute("href")).toBe("/app/ledger/categorize");
    expect(squash(link.textContent)).toContain(eur(700));
  });

  it("with no expense Categories, says so and offers New category, with no pad", async () => {
    await drawn({ empty: true });
    expect(document.body.textContent).toContain("No expense categories yet");
    expect(buttonNamed(/New category/)).toBeTruthy();
    expect(document.querySelector("[data-pad]")).toBeNull();
  });
});

describe("Targets from the keyboard, on the desk", () => {
  /** A key pressed with focus on `on` (what has it, by default); whether the page took it. */
  const press = (k: string, { on = document.activeElement ?? document.body, ...mods }: KeyboardEventInit & { on?: Element } = {}) => {
    const e = new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true, ...mods });
    act(() => void on.dispatchEvent(e));
    return e.defaultPrevented;
  };
  const typeKeys = (...keys: string[]) => keys.forEach((k) => press(k));

  /** Targets with one Category, "Food" at a Target of 400, chosen. */
  async function food(options?: Parameters<typeof drawn>[0]) {
    await putDocument(categoryDoc("Food", { target: 40_000 }));
    await drawn(options);
    await choose("Food");
  }

  it("keys digits in, rubs out with Backspace and clears with Escape, moving the chosen Category", async () => {
    await food();
    typeKeys("1", "2", "5", "0", "0");
    expect(amount()).toBe(eur(12_500));
    expect(left("Food")).toBe(eur(12_500));
    expect(press("Backspace")).toBe(true);
    expect(amount()).toBe(eur(1_250));
    expect(press("Escape")).toBe(true);
    expect(amount()).toBe(eur(40_000));
    expect(await allocations()).toEqual([]);
  });

  it("clears a keyed 0 with Escape too, and leaves Escape for the Hub with nothing keyed in", async () => {
    await food();
    expect(press("Escape")).toBe(false);
    typeKeys("0");
    expect(amount()).toBe(eur(0));
    expect(press("Escape")).toBe(true);
    expect(amount()).toBe(eur(40_000));
  });

  it("takes no key before a Category is chosen", async () => {
    await putDocument(categoryDoc("Food", { target: 40_000 }));
    await drawn();
    expect(press("7")).toBe(false);
    expect(press("Backspace")).toBe(false);
  });

  it("does nothing while typing in a field, or with Ctrl, Alt or Cmd held", async () => {
    await food();
    const field = document.body.appendChild(document.createElement("input"));
    expect(press("7", { on: field })).toBe(false);
    expect(press("Backspace", { on: field })).toBe(false);
    field.remove();
    for (const mods of [{ ctrlKey: true }, { altKey: true }, { metaKey: true }]) {
      expect(press("7", mods)).toBe(false);
      expect(press("Backspace", mods)).toBe(false);
    }
    expect(amount()).toBe(eur(40_000));
  });

  it("does nothing with a dialog, a menu or the palette open", async () => {
    await food();
    await click(control("Edit Food", "button"));
    expect(await until(() => !!document.querySelector('[role="dialog"]'))).toBe(true);
    expect(press("7", { on: document.querySelector('[role="dialog"]')! })).toBe(false);
    expect(press("7", { on: document.body })).toBe(false);
    for (const role of ["menu", "dialog"]) {
      const open = document.body.appendChild(document.createElement("div"));
      open.setAttribute("role", role);
      expect(press("7", { on: open })).toBe(false);
      open.remove();
    }
    expect(amount()).toBe(eur(40_000));
  });

  it("does nothing when Money's Window is not the focused one", async () => {
    await food({ inView: false });
    expect(press("7", { on: document.body })).toBe(false);
    expect(amount()).toBe(eur(40_000));
  });

  it("does nothing with focus outside Money's Window", async () => {
    await food({ inWindow: true });
    const outside = document.body.appendChild(document.createElement("button"));
    expect(press("7", { on: outside })).toBe(false);
    outside.remove();
    expect(press("7", { on: document.querySelector("[data-window]")! })).toBe(true);
    expect(amount()).toBe(eur(7));
  });

  it("leaves Enter to the focused button", async () => {
    await food();
    const seven = [...pad().querySelectorAll("button")].find((b) => b.textContent?.trim() === "7")!;
    act(() => seven.focus());
    expect(press("Enter")).toBe(false);
    expect(amount()).toBe(eur(40_000));
  });

  it("is not for a phone", async () => {
    const desk = window.matchMedia;
    window.matchMedia = ((q: string) => ({ matches: q.includes("max-width"), media: q, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
    try {
      await food();
      expect(press("7")).toBe(false);
      expect(amount()).toBe(eur(40_000));
    } finally {
      window.matchMedia = desk;
    }
  });
});

describe("after setting a Target", () => {
  /** Two groups, and a Category with none: the page reads Fun, then Food and Rent under Home. */
  async function three() {
    await putDocument(categoryDoc("Rent", { target: 90_000, group: "Home" }));
    await putDocument(categoryDoc("Fun", { target: 10_000 }));
    await putDocument(categoryDoc("Food", { target: 40_000, group: "Home" }));
    await drawn();
  }
  const names = () => [...document.querySelectorAll("[data-target-name]")].map((n) => n.textContent!);
  const chooser = (name: string) => row(name).querySelector<HTMLElement>("button[data-target-choose]")!;
  const setIt = async () => {
    const set = buttonNamed(/^Set for /)!;
    act(() => set.focus());
    await click(set);
  };

  it("puts focus on the next expense Category in the page's order, and announces the result", async () => {
    await three();
    const [first, second] = names();
    await choose(first!);
    await key("7", "00");
    await setIt();
    expect(await until(() => document.activeElement === chooser(second!))).toBe(true);
    const said = () => [...document.querySelectorAll('[aria-live="polite"]')].map((r) => squash(r.textContent)).join(" ");
    expect(await until(() => said().includes(squash(`${first}: ${formatCents(700)}`)))).toBe(true);
  });

  const padName = () => pad().querySelector("[data-target-pad-name]")?.textContent;
  const typeDigit = (k: string) => act(() => void (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true })));

  it("chooses the Category focus moves to, so a digit typed next is its, not the one just set", async () => {
    await three();
    const [first, second] = names();
    await choose(first!);
    await key("7", "00");
    await setIt();
    expect(await until(() => document.activeElement === chooser(second!))).toBe(true);
    expect(padName()).toBe(second);
    expect(await until(() => of(first!) === squash(`of ${formatCents(700)}`))).toBe(true);
    typeDigit("5");
    expect(amount()).toBe(eur(5));
    expect(of(second!)).toBe(squash(`of ${formatCents(5)}`));
    expect(of(first!)).toBe(squash(`of ${formatCents(700)}`));
  });

  it("goes on to New category after the last one", async () => {
    await three();
    await choose(names().at(-1)!);
    await key("7", "00");
    await setIt();
    expect(await until(() => document.activeElement === buttonNamed(/New category/))).toBe(true);
    // Nothing is chosen any more, so a digit typed here is no Category's.
    expect(padName()).toBeUndefined();
  });

  it("moves on too when the Target keyed is the usual one, with nothing to write", async () => {
    await three();
    const [first, second] = names();
    await choose(first!);
    const usual = first === "Fun" ? "100" : first === "Food" ? "400" : "900";
    await key(...usual.split(""), "00");
    await setIt();
    expect(await until(() => document.activeElement === chooser(second!))).toBe(true);
    expect(await allocations()).toEqual([]);
  });

  it("leaves focus where it was when the Target can't be saved", async () => {
    await three();
    await choose(names()[0]!);
    await key("7", "00");
    const failing = vi.spyOn(IDBObjectStore.prototype, "put").mockImplementation(() => {
      throw new DOMException("The disk is full", "QuotaExceededError");
    });
    try {
      await setIt();
      await until(() => toasts().includes("wasn't set"));
    } finally {
      failing.mockRestore();
    }
    expect(document.activeElement).toBe(buttonNamed(/^Set for /));
  });
});

describe("Targets on a phone", () => {
  let desk: typeof window.matchMedia;
  beforeAll(() => {
    desk = window.matchMedia;
    window.matchMedia = ((query: string) => ({ matches: query === "(max-width: 767px)", media: query, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
  });
  afterAll(() => {
    window.matchMedia = desk;
  });

  it("has no Import statement: a phone finds it in Look up", async () => {
    await putDocument(categoryDoc("Food", { target: 40_000 }));
    await drawn();
    expect(buttonNamed(/^Import statement$/)).toBeUndefined();
  });

  it("opens the pad only once a Category is chosen, and Cancel closes it, changing nothing", async () => {
    await putDocument(categoryDoc("Food", { target: 40_000 }));
    await drawn();
    expect(document.querySelector("[data-pad]")).toBeNull();
    await choose("Food");
    expect(squash(pad().querySelector("[data-target-pad-name]")?.textContent)).toBe("Food");
    await key("5", "00");
    expect(of("Food")).toBe(squash(`of ${formatCents(500)}`));

    await click(buttonNamed(/^Cancel$/)!);
    expect(document.querySelector("[data-pad]")).toBeNull();
    expect(row("Food").querySelector("[data-target-choose]")!.hasAttribute("aria-current")).toBe(false);
    expect(of("Food")).toBe(squash(`of ${formatCents(40_000)}`));
    expect(await allocations()).toEqual([]);
    // Focus goes back to the Category, not to the page's start.
    expect(document.activeElement).toBe(row("Food").querySelector("[data-target-choose]"));

    // Chosen again, what was keyed in is gone.
    await choose("Food");
    expect(amount()).toBe(eur(40_000));
  });
});

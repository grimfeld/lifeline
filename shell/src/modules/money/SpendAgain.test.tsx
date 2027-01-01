// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router";
import { addDays, documentsTable, initApps, putDocument, todayStr } from "@lifeline/core";
import { Toaster } from "@lifeline/ui";

/**
 * Spend again on Money's Spend page (spec #949): the most repeated labelled
 * Spends, one tap each, with Undo. Which ones, and in what order, is Pocket's
 * (`spendAgain.test.ts`); how many a screen shows is `money-spend.spec.ts`'s.
 */
let moneyShell: typeof import("./MoneyModule").moneyShell;
/** Amounts as the runner's locale writes them. */
let eur: (cents: number) => string;
const squash = (s: string) => s.replace(/\s+/g, "");

let root: Root | null = null;
beforeAll(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
  const [{ ledgerApp, formatCents }, { pocketApp }, { pricesApp }] = await Promise.all([import("@lifeline/app-ledger"), import("@lifeline/app-pocket"), import("@lifeline/app-prices")]);
  eur = formatCents;
  initApps([ledgerApp, pocketApp, pricesApp]);
  ({ moneyShell } = await import("./MoneyModule"));
}, 180_000);
afterEach(async () => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = "";
  await documentsTable().clear();
});
const wait = (ms: number) => act(() => new Promise<void>((r) => setTimeout(r, ms)));
/** Waits, up to two seconds, for the live queries to read what was put: a busy runner is slow to. */
async function until(done: () => boolean) {
  for (let i = 0; i < 40 && !done(); i++) await wait(50);
  expect(done()).toBe(true);
}

async function drawn() {
  root = createRoot(document.body.appendChild(document.createElement("div")));
  act(() =>
    root!.render(
      <MemoryRouter initialEntries={["/module/money"]}>
        <moneyShell.Layout>
          <Routes>
            {moneyShell.pages.map(({ path: p, component: Page }) => (
              <Route key={p} path={p ? `/module/money/${p}` : "/module/money"} element={<Page />} />
            ))}
          </Routes>
        </moneyShell.Layout>
        <Toaster />
      </MemoryRouter>,
    ),
  );
  await until(() => !!document.querySelector("[data-pad], [data-spend-again]") || !!document.querySelector("main")?.textContent?.includes("No allowance"));
  await wait(100);
  return document.querySelector("main")!;
}

const thisMonth = () => `${todayStr().slice(0, 7)}-01`;
const allowanceDoc = (name: string, amount: number, over: Record<string, unknown> = {}) => ({ type: "pocket_allowance", title: "", name, period: "month", from: thisMonth(), to: "", amount, emoji: "", color: "", ...over });
const spendDoc = (allowanceId: string, amount: number, label: string, date = addDays(todayStr(), -3)) => ({ type: "pocket_spend", title: "", allowanceId, amount, date, label });

const section = () => document.querySelector("[data-spend-again]");
const entries = () => [...document.querySelectorAll<HTMLButtonElement>("[data-spend-again-entry]")];
const shown = () => entries().map((e) => squash(e.textContent ?? ""));
const spends = async () => (await documentsTable().toArray()).filter((d) => d.type === "pocket_spend" && !d.deleted) as unknown as { allowanceId: string; amount: number; date: string; label: string }[];
const toasts = () => document.querySelector("[data-sonner-toaster]")?.textContent ?? "";
const click = async (el: Element) => {
  act(() => (el as HTMLElement).click());
  await wait(150);
};

describe("Spend again", () => {
  it("lists the most repeated labelled Spends, each with its latest amount and the Allowance it goes into", async () => {
    const eating = await putDocument(allowanceDoc("Eating out", 30_000));
    const coffee = await putDocument(allowanceDoc("Coffee", 5_000));
    await putDocument(spendDoc(eating.id, 1_200, "Lunch", addDays(todayStr(), -5)));
    await putDocument(spendDoc(eating.id, 1_250, "lunch ", addDays(todayStr(), -2)));
    await putDocument(spendDoc(coffee.id, 350, "Flat white"));
    await putDocument(spendDoc(coffee.id, 900, ""));
    await drawn();
    await until(() => entries().length > 0);
    expect(section()?.querySelector("h2")?.textContent).toBe("Spend again");
    expect(shown()).toEqual([squash(`lunch${eur(1_250)}Eating out`), squash(`Flat white${eur(350)}Coffee`)]);
    // A screen reader hears the entries under their heading.
    expect(section()?.getAttribute("aria-labelledby")).toBe(section()?.querySelector("h2")?.id);
  });

  it("is not there with no labelled Spends, nor with none a running Allowance can cover", async () => {
    const coffee = await putDocument(allowanceDoc("Coffee", 1_000));
    await putDocument(spendDoc(coffee.id, 300, ""));
    await drawn();
    expect(section()).toBeNull();
    act(() => root?.unmount());
    await putDocument(spendDoc(coffee.id, 800, "Beans"));
    await drawn();
    expect(section()).toBeNull();
  });

  it("records the Spend for today in one tap, says what is left with Undo, and Undo removes it", async () => {
    const eating = await putDocument(allowanceDoc("Eating out", 30_000));
    await putDocument(spendDoc(eating.id, 1_250, "Lunch"));
    await drawn();
    await until(() => entries().length > 0);
    await click(entries()[0]!);
    expect(await spends()).toHaveLength(2);
    expect(await spends()).toContainEqual(expect.objectContaining({ allowanceId: eating.id, amount: 1_250, date: todayStr(), label: "Lunch" }));
    const said = [...document.querySelectorAll('[aria-live="polite"], [role="status"]')].map((r) => squash(r.textContent ?? "")).join(" ");
    expect(said).toContain(squash(`Lunch, Eating out: ${eur(30_000 - 2_500)} left`));
    const undo = [...document.querySelector("[data-sonner-toaster]")!.querySelectorAll("button")].find((b) => b.textContent?.trim() === "Undo")!;
    await click(undo);
    expect(await spends()).toEqual([expect.objectContaining({ date: addDays(todayStr(), -3) })]);
  });

  it("says so when the Spend can't be saved, and leaves focus where it was", async () => {
    const eating = await putDocument(allowanceDoc("Eating out", 30_000));
    await putDocument(spendDoc(eating.id, 1_250, "Lunch"));
    await drawn();
    await until(() => entries().length > 0);
    const entry = entries()[0]!;
    act(() => entry.focus());
    const failing = vi.spyOn(IDBObjectStore.prototype, "put").mockImplementation(() => {
      throw new DOMException("The disk is full", "QuotaExceededError");
    });
    try {
      await click(entry);
    } finally {
      failing.mockRestore();
    }
    expect(toasts()).toContain("wasn't saved");
    expect(await spends()).toHaveLength(1);
    expect(document.activeElement).toBe(entry);
  });

  describe("after a tap, puts focus on what comes next", () => {
    it("the entry tapped, while it is still listed, to spend it again", async () => {
      const eating = await putDocument(allowanceDoc("Eating out", 30_000));
      await putDocument(spendDoc(eating.id, 1_250, "Lunch", addDays(todayStr(), -4)));
      await putDocument(spendDoc(eating.id, 1_250, "Lunch", addDays(todayStr(), -3)));
      await putDocument(spendDoc(eating.id, 900, "Cinema"));
      await drawn();
      await until(() => entries().length > 0);
      // Cinema moves up beside Lunch once spent again: focus follows it.
      const cinema = entries()[1]!;
      act(() => cinema.focus());
      await click(cinema);
      await until(() => squash(document.activeElement?.textContent ?? "") === squash(`Cinema${eur(900)}Eating out`));
    });

    it("the entry that takes its place, when the tapped one drops off", async () => {
      const coffee = await putDocument(allowanceDoc("Coffee", 700));
      const eating = await putDocument(allowanceDoc("Eating out", 30_000));
      await putDocument(spendDoc(coffee.id, 350, "Flat white", addDays(todayStr(), -2)));
      await putDocument(spendDoc(eating.id, 1_250, "Lunch", addDays(todayStr(), -4)));
      await drawn();
      await until(() => entries().length > 0);
      expect(shown()[0]).toBe(squash(`Flat white${eur(350)}Coffee`));
      act(() => entries()[0]!.focus());
      // Coffee then has nothing left: Flat white drops off, Lunch takes its place.
      await click(entries()[0]!);
      await until(() => entries().length === 1);
      expect(shown()).toEqual([squash(`Lunch${eur(1_250)}Eating out`)]);
      expect(document.activeElement).toBe(entries()[0]);
    });

    it("the pad's amount, when the list empties", async () => {
      const coffee = await putDocument(allowanceDoc("Coffee", 700));
      await putDocument(spendDoc(coffee.id, 350, "Flat white"));
      await drawn();
      await until(() => entries().length > 0);
      act(() => entries()[0]!.focus());
      await click(entries()[0]!);
      await until(() => section() === null);
      expect(document.activeElement).toBe(document.querySelector("[data-pad-amount]"));
    });
  });
});

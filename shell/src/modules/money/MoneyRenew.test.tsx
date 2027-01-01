// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { act, Suspense, type ComponentType } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router";
import { addDays, documentsTable, initApps, putDocument, todayStr } from "@lifeline/core";
import { Toaster } from "@lifeline/ui";

/** Renewing ended Allowances (spec #949): one Card on Money's Spend, and Pocket's own page as before. */
let MoneySpend: ComponentType;
let PocketScreen: ComponentType;
let root: Root | null = null;

beforeAll(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
  const [{ pocketApp }, spend] = await Promise.all([import("@lifeline/app-pocket"), import("./MoneySpend")]);
  initApps([pocketApp]);
  MoneySpend = spend.MoneySpend;
  PocketScreen = pocketApp.screens![0]!.component as ComponentType;
}, 180_000);
afterEach(async () => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = "";
  await documentsTable().clear();
});

const wait = (ms = 80) => act(() => new Promise<void>((r) => setTimeout(r, ms)));

async function drawn(Page: ComponentType) {
  root = createRoot(document.body.appendChild(document.createElement("main")));
  act(() =>
    root!.render(
      <MemoryRouter>
        <Suspense>
          <Page />
        </Suspense>
        <Toaster />
      </MemoryRouter>,
    ),
  );
  // Pocket's screen loads on first visit: wait for it, then for its Documents.
  for (let i = 0; i < 100 && !document.querySelector("main h1"); i++) await wait(20);
  await wait(150);
  return document.querySelector("main")!;
}

/** The first day of the month `back` months before this one. */
const monthsAgo = (back: number) => {
  let first = `${todayStr().slice(0, 7)}-01`;
  for (let i = 0; i < back; i++) first = `${addDays(first, -1).slice(0, 7)}-01`;
  return first;
};
const allowance = (name: string, over: Record<string, unknown> = {}) => putDocument({ type: "pocket_allowance", title: "", name, period: "month", from: monthsAgo(1), to: "", amount: 5_000, emoji: "🍕", color: "", ...over });
const stored = async () =>
  (await documentsTable().toArray()).filter((d) => d.type === "pocket_allowance" && !d.deleted) as unknown as { id: string; name: string; from: string; amount: number; emoji: string }[];
const thisMonths = async () => (await stored()).filter((a) => a.from === monthsAgo(0)).map((a) => a.name).sort();

const buttons = () => [...document.querySelectorAll<HTMLButtonElement>("button")];
const button = (name: string) => buttons().find((b) => (b.getAttribute("aria-label") ?? b.textContent?.trim()) === name);
const press = async (name: string) => {
  const b = button(name)!;
  act(() => {
    b.focus();
    b.click();
  });
  await wait(150);
};
const toasts = () => document.querySelector("[data-sonner-toaster]")?.textContent ?? "";
const card = () => document.querySelector("[data-spend-renew]");
const listed = () => [...document.querySelectorAll("[data-spend-renew] [data-renew-name]")].map((e) => e.textContent).sort();
const rowOf = (name: string) => [...document.querySelectorAll("[data-spend-allowance]")].find((r) => r.querySelector("[data-spend-name]")?.textContent === name);

describe("Pocket's own page", () => {
  it("renews all ended Allowances from its banner, and says how many", async () => {
    await allowance("Coffee");
    await allowance("Fun");
    await drawn(PocketScreen);
    await press("Renew all");
    expect(await thisMonths()).toEqual(["Coffee", "Fun"]);
    expect(toasts()).toContain("Renewed 2 allowances");
    expect(button("Renew all")).toBeUndefined();
  });
});

describe("Renew on Spend", () => {
  it("has no Card when nothing ended can be renewed", async () => {
    await allowance("Running", { from: monthsAgo(0) });
    await allowance("Trip", { period: "custom", from: addDays(todayStr(), -9), to: addDays(todayStr(), -1) });
    await allowance("Renewed already");
    await allowance("Renewed already", { from: monthsAgo(0) });
    await drawn(MoneySpend);
    expect(card()).toBeNull();
  });

  it("with nothing running, offers New allowance, no pad, and the Card; Renew makes the next one, says so and focuses it", async () => {
    await allowance("Coffee");
    await drawn(MoneySpend);
    expect(button("New allowance")).toBeTruthy();
    expect(document.querySelector("[data-pad]")).toBeNull();
    expect(listed()).toEqual(["Coffee"]);
    expect(button("Renew all")).toBeUndefined();

    await press("Renew Coffee");
    expect((await stored()).find((a) => a.from === monthsAgo(0))).toMatchObject({ name: "Coffee", amount: 5_000, emoji: "🍕" });
    expect(toasts()).toContain("Coffee renewed");
    expect(card()).toBeNull();
    expect(document.querySelector("[data-pad]")).toBeTruthy();
    expect(document.activeElement).toBe(rowOf("Coffee")!.querySelector("button"));
  });

  it("with several, renews one and keeps the others in the Card", async () => {
    await allowance("Coffee");
    await allowance("Fun");
    await allowance("Running", { from: monthsAgo(0) });
    await drawn(MoneySpend);
    expect(listed()).toEqual(["Coffee", "Fun"]);
    expect(button("Renew all")).toBeTruthy();

    await press("Renew Fun");
    expect(listed()).toEqual(["Coffee"]);
    expect(button("Renew all")).toBeUndefined();
    expect(document.activeElement).toBe(rowOf("Fun")!.querySelector("button"));
  });

  it("Renew all renews every one, says how many and focuses the first of them", async () => {
    await allowance("Coffee");
    await allowance("Fun");
    await drawn(MoneySpend);
    await press("Renew all");
    expect(await thisMonths()).toEqual(["Coffee", "Fun"]);
    expect(toasts()).toContain("Renewed 2 allowances");
    expect(card()).toBeNull();
    expect(document.activeElement).toBe(document.querySelector("[data-spend-allowance] button"));
  });

  it("keeps a renewal that has itself ended in the Card, and focuses its Renew", async () => {
    await allowance("Coffee", { from: monthsAgo(2) });
    await drawn(MoneySpend);
    await press("Renew Coffee");
    expect(listed()).toEqual(["Coffee"]);
    expect(document.activeElement).toBe(button("Renew Coffee"));
  });

  it("pressed twice at once, renews once", async () => {
    await allowance("Coffee");
    await drawn(MoneySpend);
    const b = button("Renew Coffee")!;
    act(() => {
      b.click();
      b.click();
    });
    await wait(150);
    expect(await thisMonths()).toEqual(["Coffee"]);
  });

  it("says so when a renewal fails, and leaves the Allowance and focus where they were", async () => {
    await allowance("Coffee");
    await drawn(MoneySpend);
    const failing = vi.spyOn(IDBObjectStore.prototype, "put").mockImplementation(() => {
      throw new DOMException("The disk is full", "QuotaExceededError");
    });
    try {
      await press("Renew Coffee");
    } finally {
      failing.mockRestore();
    }
    expect(toasts()).toContain("Coffee wasn't renewed: ");
    expect(toasts()).toContain("The disk is full");
    expect(listed()).toEqual(["Coffee"]);
    expect(document.activeElement).toBe(button("Renew Coffee"));
  });

  it("says so when the stored Allowances can't be read, and renews nothing", async () => {
    await allowance("Coffee");
    await allowance("Fun");
    await drawn(MoneySpend);
    for (const [name, said] of [["Renew Coffee", "Coffee wasn't renewed: "], ["Renew all", "Nothing was renewed: "]] as const) {
      const failing = vi.spyOn(IDBIndex.prototype, "getAll").mockImplementation(() => {
        throw new DOMException("The store is closed", "InvalidStateError");
      });
      try {
        await press(name);
      } finally {
        failing.mockRestore();
      }
      expect(toasts()).toContain(said);
    }
    expect(await thisMonths()).toEqual([]);
    expect(listed()).toEqual(["Coffee", "Fun"]);
  });
});

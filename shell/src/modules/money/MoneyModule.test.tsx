// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router";
import { initApps, type AppManifest } from "@lifeline/core";

/**
 * Money's places at the desk (spec #947): Targets (the Budget's screen, under
 * Till's name), then Overview at an address of its own, the places to read,
 * and Settings, which holds Money's raw data links.
 */
let MONEY_PLACES: typeof import("./MoneyModule").MONEY_PLACES;
let moneyShell: typeof import("./MoneyModule").moneyShell;
let apps: AppManifest[] = [];

let root: Root | null = null;
beforeAll(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
  const [{ ledgerApp }, { pocketApp }, { pricesApp }] = await Promise.all([import("@lifeline/app-ledger"), import("@lifeline/app-pocket"), import("@lifeline/app-prices")]);
  apps = [ledgerApp, pocketApp, pricesApp];
  initApps(apps);
  ({ MONEY_PLACES, moneyShell } = await import("./MoneyModule"));
}, 180_000);
afterEach(async () => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = "";
});
const wait = (ms: number) => act(() => new Promise<void>((r) => setTimeout(r, ms)));

/** Money at an address, as the shell draws a Module page: its Layout around the page at that path. */
async function drawn(path: string) {
  root = createRoot(document.body.appendChild(document.createElement("div")));
  act(() =>
    root!.render(
      <MemoryRouter initialEntries={[path]}>
        <moneyShell.Layout>
          <Routes>
            {moneyShell.pages.map(({ path: p, component: Page }) => (
              <Route key={p} path={p ? `/module/money/${p}` : "/module/money"} element={<Page />} />
            ))}
          </Routes>
        </moneyShell.Layout>
      </MemoryRouter>,
    ),
  );
  await wait(100);
  const aside = document.querySelector("aside")!;
  const names = (links: Iterable<Element>) => [...links].map((a) => a.textContent!.replace(/\s+/g, " ").trim());
  return { aside, main: document.querySelector("main")!, desk: names(aside.querySelectorAll("a")), current: names(aside.querySelectorAll("a[aria-current=page]")) };
}

describe("Money's places", () => {
  it("are Targets, Overview, Pocket, Transactions, Reports, Prices and Settings, in that order", () => {
    expect(MONEY_PLACES.map((p) => p.title)).toEqual(["Targets", "Overview", "Pocket", "Transactions", "Reports", "Prices", "Settings"]);
  });

  it("open the Budget's screen as Targets, the same screens as before, and Money's own Overview and Settings pages", () => {
    expect(MONEY_PLACES.map((p) => p.screen ?? `page:${p.page}`)).toEqual([
      "ledger.budget",
      "page:overview",
      "pocket.home",
      "ledger.register",
      "ledger.reports",
      "prices.home",
      "page:settings",
    ]);
  });

  it("show Overview at /module/money/overview, marked as current there", async () => {
    const d = await drawn("/module/money/overview");
    expect(d.current).toEqual(["Overview"]);
    expect(d.main.textContent).toContain("Money");
  });

  it("still show Overview at /module/money, marked as current there too", async () => {
    const d = await drawn("/module/money");
    expect(d.current).toEqual(["Overview"]);
    expect(moneyShell.pages.find((p) => p.path === "")?.component).toBe(moneyShell.pages.find((p) => p.path === "overview")?.component);
  });

  it("leave the raw data links out of the list of places", async () => {
    const d = await drawn("/module/money");
    expect(d.desk).toEqual(["Targets", "Overview", "Pocket", "Transactions", "Reports", "Prices", "Settings"]);
    expect(d.aside.textContent).not.toContain("Raw data");
    expect(d.aside.querySelector('a[href^="/base/"]')).toBeNull();
  });
});

describe("Money's Settings", () => {
  it("holds a link to the Bases of every type Money's Apps own, where the list of places had them", async () => {
    const d = await drawn("/module/money/settings");
    expect(d.current).toEqual(["Settings"]);
    const types = apps.flatMap((a) => a.types ?? []).filter((t) => !t.internal);
    expect(types.length).toBeGreaterThan(0);
    const hrefs = [...d.main.querySelectorAll('a[href^="/base/"]')].map((a) => a.getAttribute("href"));
    expect(hrefs.sort()).toEqual(types.map((t) => `/base/${t.id}`).sort());
  });
});

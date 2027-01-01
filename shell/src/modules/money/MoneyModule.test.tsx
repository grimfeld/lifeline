// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router";
import { documentsTable, initApps, putDocument, todayStr, type AppManifest } from "@lifeline/core";

/**
 * Money's places at the desk (spec #947): Targets (the Budget's screen, under
 * Till's name), then Overview at an address of its own, the places to read,
 * and Settings, which holds Money's raw data links.
 */
let MONEY_PLACES: typeof import("./MoneyModule").MONEY_PLACES;
let moneyShell: typeof import("./MoneyModule").moneyShell;
let apps: AppManifest[] = [];
/** Amounts as the runner's locale writes them: CI runs these tests on a French desk too. */
let eur: (cents: number) => string;
/** Text with its whitespace removed, so a locale's (narrow) no-break spaces don't matter. */
const squash = (s: string) => s.replace(/\s+/g, "");

let root: Root | null = null;
beforeAll(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
  const [{ ledgerApp, formatCents }, { pocketApp }, { pricesApp }] = await Promise.all([import("@lifeline/app-ledger"), import("@lifeline/app-pocket"), import("@lifeline/app-prices")]);
  apps = [ledgerApp, pocketApp, pricesApp];
  eur = formatCents;
  initApps(apps);
  ({ MONEY_PLACES, moneyShell } = await import("./MoneyModule"));
}, 180_000);
afterEach(async () => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = "";
  await documentsTable().clear();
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
  const row = document.querySelector("[data-module-tabs]");
  return {
    aside,
    main: document.querySelector("main")!,
    desk: names(aside.querySelectorAll("a")),
    current: names(aside.querySelectorAll("a[aria-current=page]")),
    tabs: names(row?.querySelectorAll("a") ?? []),
    tabCurrent: names(row?.querySelectorAll("a[aria-current=page]") ?? []),
  };
}

describe("Money's places", () => {
  it("are Categorize, Targets, Overview, Pocket, Transactions, Reports, Prices and Settings, in that order", () => {
    expect(MONEY_PLACES.map((p) => p.title)).toEqual(["Categorize", "Targets", "Overview", "Pocket", "Transactions", "Reports", "Prices", "Settings"]);
  });

  it("open the Budget's screen as Targets, the same screens as before, and Money's own Overview and Settings pages", () => {
    expect(MONEY_PLACES.map((p) => p.screen ?? `page:${p.page}`)).toEqual([
      "ledger.categorize",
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
    expect(d.desk).toEqual(["Categorize", "Targets", "Overview", "Pocket", "Transactions", "Reports", "Prices", "Settings"]);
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

describe("Money's places on a phone", () => {
  it("are one row of equal tabs, Categorize, Targets then Look up, apart from the desk's", async () => {
    const d = await drawn("/module/money/overview");
    expect(d.tabs).toEqual(["Categorize", "Targets", "Look up"]);
    expect(d.desk).not.toContain("Look up");
  });

  it.each([
    "/module/money",
    "/module/money/overview",
    "/module/money/look-up",
    "/module/money/settings",
    "/app/ledger",
    "/app/ledger/reports",
    "/app/pocket",
    "/app/prices",
    "/app/prices/p/some-product",
    "/base/ledger_transaction",
    "/base/pocket_allowance",
  ])("mark Look up as current at %s", async (path) => {
    expect((await drawn(path)).tabCurrent).toEqual(["Look up"]);
  });

  it("mark Targets, not Look up, as current on the Budget's screen", async () => {
    expect((await drawn("/app/ledger/budget")).tabCurrent).toEqual(["Targets"]);
  });

  it("mark Categorize, not Look up, as current on its screen", async () => {
    expect((await drawn("/app/ledger/categorize")).tabCurrent).toEqual(["Categorize"]);
  });
});

describe("Categorize's count", () => {
  it("is how many Transactions wait for a Category, on the desk and the phone, and none when nothing waits", async () => {
    const empty = await drawn("/module/money/overview");
    expect(empty.desk[0]).toBe("Categorize");
    expect(empty.tabs[0]).toBe("Categorize");
    act(() => root?.unmount());
    for (const d of [category("food", 0), spend(700, "food"), spend(500), spend(300), { ...spend(900), kind: "income" }]) await putDocument(d);
    const d = await drawn("/module/money/overview");
    expect(d.desk[0]).toBe("Categorize 3");
    expect(d.tabs[0]).toBe("Categorize 3");
  });
});

/** The Ledger's documents, as its repo stores them. */
const account = (title: string, openingBalance: number) => ({ type: "ledger_account", title, flavor: "checking", openingBalance, archived: false });
const category = (id: string, target: number) => ({ id, type: "ledger_category", title: id, kind: "expense", group: "", target, accumulating: false });
const spend = (amount: number, categoryId = "", accountId = "") => ({ type: "ledger_transaction", title: "", kind: "expense", date: todayStr(), amount, categoryId, accountId, payee: "Shop" });

describe("Look up", () => {
  const rows = (main: Element) => [...main.querySelectorAll("[data-look-up-places] a")].map((a) => [a.querySelector("[data-look-up-title]")?.textContent, a.getAttribute("href")]);
  const figures = (main: Element) => Object.fromEntries([...main.querySelectorAll("[data-look-up-places] a")].map((a) => [a.querySelector("[data-look-up-title]")?.textContent, a.querySelector("[data-look-up-figure]")?.textContent]));

  it("lists the eight places in order, each opening what it names, with Accounts, Recurring and Rules opening those tabs of Transactions", async () => {
    const d = await drawn("/module/money/look-up");
    expect(rows(d.main)).toEqual([
      ["Overview", "/module/money/overview"],
      ["Transactions", "/app/ledger"],
      ["Pocket", "/app/pocket"],
      ["Accounts", "/app/ledger?tab=accounts"],
      ["Recurring", "/app/ledger?tab=recurring"],
      ["Rules", "/app/ledger?tab=rules"],
      ["Reports", "/app/ledger/reports"],
      ["Prices", "/app/prices"],
    ]);
  });

  it("ends with Add transaction, which opens today's form, and Settings", async () => {
    const d = await drawn("/module/money/look-up");
    const foot = d.main.querySelector("[data-look-up-foot]")!;
    expect(foot.querySelector('a[href="/module/money/settings"]')?.textContent).toContain("Settings");
    const add = [...foot.querySelectorAll("button")].find((b) => b.textContent?.includes("Add transaction"))!;
    act(() => add.click());
    await wait(50);
    const dialog = document.querySelector('[role="dialog"]')!;
    expect(dialog.textContent).toContain("Add transaction");
    // Today's form: its Day is today.
    const today = new Intl.DateTimeFormat(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric" }).format(new Date()).replace(/,/g, "");
    expect(dialog.querySelector("#tx-date")?.textContent).toBe(today);
  });

  it("shows net worth and Budget used against the month's Targets", async () => {
    for (const d of [account("Current", 100_000), account("Savings", 50_000), category("food", 30_000), category("fun", 5_000), spend(12_000, "food"), spend(500)]) await putDocument(d);
    const d = await drawn("/module/money/look-up");
    const figures = squash(d.main.querySelector("[data-look-up-figures]")!.textContent!);
    expect(figures).toContain(squash(`Net worth${eur(150_000)}`));
    expect(figures).toContain(squash(`Budget used${eur(12_500)} of ${eur(35_000)}`));
  });

  it("with no Accounts has no net worth, and with no Targets shows what was spent", async () => {
    for (const d of [category("food", 0), spend(700, "food")]) await putDocument(d);
    const d = await drawn("/module/money/look-up");
    const figures = squash(d.main.querySelector("[data-look-up-figures]")!.textContent!);
    expect(figures).not.toContain("Networth");
    expect(figures).toContain(squash(`Budget used${eur(700)} spent`));
  });

  it("shows one figure beside each place, read off the Workspace's data, and keeps it live", async () => {
    const month = new Date().toLocaleDateString(undefined, { month: "long" });
    for (const d of [
      account("Current", 100_000),
      { ...account("Old", 0), archived: true },
      category("food", 30_000),
      spend(12_000, "food"),
      spend(500),
      { type: "ledger_rule", title: "", match: "Shop", mode: "contains", never: false, categoryId: "food", kind: "expense" },
      { type: "pocket_allowance", title: "", name: "Eating out", period: "month", from: `${todayStr().slice(0, 7)}-01`, to: "", amount: 5_000 },
      { type: "price_product", title: "Oat milk", dimension: "volume", unit: "l" },
    ])
      await putDocument(d);
    const d = await drawn("/module/money/look-up");
    expect(figures(d.main)).toEqual({
      Overview: month,
      Transactions: "1 uncategorized",
      Pocket: `${eur(5_000)} left`,
      Accounts: "1",
      Recurring: "Nothing due",
      Rules: "1",
      Reports: `${eur(12_500)} spent`,
      Prices: "1",
    });
    await putDocument(account("Savings", 0));
    await wait(100);
    expect(figures(d.main).Accounts).toBe("2");
  });

  it("with nothing yet, says so in words rather than zero amounts", async () => {
    const d = await drawn("/module/money/look-up");
    expect(figures(d.main)).toMatchObject({ Transactions: "None yet", Pocket: "None running", Accounts: "None yet", Recurring: "Nothing due", Rules: "None yet", Reports: "Nothing spent", Prices: "None yet" });
  });
});

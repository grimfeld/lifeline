// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router";
import { addDays, documentsTable, initApps, putDocument, todayStr, type AppManifest } from "@lifeline/core";
import { ContentContainer, DocumentTitleScope, Toaster } from "@lifeline/ui";

/**
 * Money's places at the desk (spec #947, #948): Spend, which Money opens on,
 * Targets (the Budget's screen, under Till's name), then Overview at an
 * address of its own, the places to read, and Settings, which holds Money's
 * raw data links.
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
/** Checks again and again, for up to four seconds, until it holds: the page's live reads of the store answer later on a busy machine. */
async function until(check: () => void) {
  for (let i = 0; i < 80; i++) {
    try {
      return check();
    } catch {
      await wait(50);
    }
  }
  check();
}
/** How many of the Allowances put in the store run today: the rows Spend has once it has read them. */
const runningInStore = async () =>
  ((await documentsTable().toArray()) as unknown as { type: string; deleted: number; from: string; to: string }[]).filter((d) => d.type === "pocket_allowance" && !d.deleted && d.from <= todayStr() && (!d.to || d.to >= todayStr())).length;

/** Money at an address, as the shell draws a Module page: its Layout around the page at that path. Spend comes back with its Allowances read; anything else a test put, it waits for (`until`). */
async function drawn(path: string, { inView = true, inWindow = false, narrow = false }: { inView?: boolean; inWindow?: boolean; narrow?: boolean } = {}) {
  // In a Window, Money sits in a [data-window], as the Hub draws each one; its index sits outside them.
  const win = document.body.appendChild(document.createElement(inWindow ? "section" : "div"));
  if (inWindow) win.setAttribute("data-window", "module:money");
  root = createRoot(win.appendChild(document.createElement("div")));
  const layout = (
    <moneyShell.Layout>
      <Routes>
        {moneyShell.pages.map(({ path: p, component: Page }) => (
          <Route key={p} path={p ? `/module/money/${p}` : "/module/money"} element={<Page />} />
        ))}
      </Routes>
    </moneyShell.Layout>
  );
  act(() =>
    root!.render(
      <MemoryRouter initialEntries={[path]}>
        {/* As the Hub draws a Window: in view when it is the front one (ADR 0133). A narrow one is a content container jsdom measures 0 px wide. */}
        <DocumentTitleScope value={inView}>{narrow ? <ContentContainer>{layout}</ContentContainer> : layout}</DocumentTitleScope>
        <Toaster />
      </MemoryRouter>,
    ),
  );
  await wait(100);
  if (path === "/module/money") {
    const running = await runningInStore();
    await until(() => expect(document.querySelectorAll("[data-spend-allowance]")).toHaveLength(running));
  }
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
  it("are Spend, Categorize, Targets, Overview, Pocket, Transactions, Reports, Prices and Settings, in that order", () => {
    expect(MONEY_PLACES.map((p) => p.title)).toEqual(["Spend", "Categorize", "Targets", "Overview", "Pocket", "Transactions", "Reports", "Prices", "Settings"]);
  });

  it("open Money's own Spend page, the Budget's screen as Targets, the same screens as before, and Money's own Overview and Settings pages", () => {
    expect(MONEY_PLACES.map((p) => p.screen ?? `page:${p.page}`)).toEqual([
      "page:",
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

  it("show Spend at /module/money, marked as current there, and Overview no longer", async () => {
    const d = await drawn("/module/money");
    expect(d.current).toEqual(["Spend"]);
    expect(d.main.querySelector("h1")?.textContent).toBe("Spend");
  });

  it("leave the raw data links out of the list of places", async () => {
    const d = await drawn("/module/money");
    expect(d.desk).toEqual(["Spend", "Categorize", "Targets", "Overview", "Pocket", "Transactions", "Reports", "Prices", "Settings"]);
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
  it("are one row of equal tabs, Spend, Categorize, Targets then Look up, apart from the desk's", async () => {
    const d = await drawn("/module/money/overview");
    expect(d.tabs).toEqual(["Spend", "Categorize", "Targets", "Look up"]);
    expect(d.desk).not.toContain("Look up");
  });

  it.each([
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

  it("mark Spend, not Look up, as current at /module/money", async () => {
    expect((await drawn("/module/money")).tabCurrent).toEqual(["Spend"]);
  });

  it("mark Categorize, not Look up, as current on its screen", async () => {
    expect((await drawn("/app/ledger/categorize")).tabCurrent).toEqual(["Categorize"]);
  });
});

describe("Categorize's count", () => {
  it("is how many Transactions wait for a Category, on the desk and the phone, and none when nothing waits", async () => {
    const empty = await drawn("/module/money/overview");
    expect(empty.desk[1]).toBe("Categorize");
    expect(empty.tabs[1]).toBe("Categorize");
    act(() => root?.unmount());
    for (const d of [category("food", 0), spend(700, "food"), spend(500), spend(300), { ...spend(900), kind: "income" }]) await putDocument(d);
    await drawn("/module/money/overview");
    const counts = () => ["aside", "[data-module-tabs]"].map((within) => document.querySelector(within)?.querySelectorAll("a")[1]?.textContent?.replace(/\s+/g, " ").trim());
    await until(() => expect(counts()).toEqual(["Categorize 3", "Categorize 3"]));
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

  it("ends with Add transaction, which opens today's form, Import statement and Settings", async () => {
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
    const figures = () => squash(d.main.querySelector("[data-look-up-figures]")!.textContent!);
    await until(() => {
      expect(figures()).toContain(squash(`Net worth${eur(150_000)}`));
      expect(figures()).toContain(squash(`Budget used${eur(12_500)} of ${eur(35_000)}`));
    });
  });

  it("with no Accounts has no net worth, and with no Targets shows what was spent", async () => {
    for (const d of [category("food", 0), spend(700, "food")]) await putDocument(d);
    const d = await drawn("/module/money/look-up");
    const figures = () => squash(d.main.querySelector("[data-look-up-figures]")!.textContent!);
    await until(() => expect(figures()).toContain(squash(`Budget used${eur(700)} spent`)));
    expect(figures()).not.toContain("Networth");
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
    const expected = {
      Overview: month,
      Transactions: "1 uncategorized",
      Pocket: `${eur(5_000)} left`,
      Accounts: "1",
      Recurring: "Nothing due",
      Rules: "1",
      Reports: `${eur(12_500)} spent`,
      Prices: "1",
    };
    await until(() => expect(figures(d.main)).toEqual(expected));
    await putDocument(account("Savings", 0));
    await until(() => expect(figures(d.main).Accounts).toBe("2"));
  });

  it("with nothing yet, says so in words rather than zero amounts", async () => {
    const d = await drawn("/module/money/look-up");
    expect(figures(d.main)).toMatchObject({ Transactions: "None yet", Pocket: "None running", Accounts: "None yet", Recurring: "Nothing due", Rules: "None yet", Reports: "Nothing spent", Prices: "None yet" });
  });
});

/** Pocket's documents, as its repo stores them. */
const thisMonth = () => `${todayStr().slice(0, 7)}-01`;
const allowanceDoc = (name: string, amount: number, over: Record<string, unknown> = {}) => ({ type: "pocket_allowance", title: "", name, period: "month", from: thisMonth(), to: "", amount, emoji: "", color: "", ...over });
const spendDoc = (allowanceId: string, amount: number, label = "", date = todayStr()) => ({ type: "pocket_spend", title: "", allowanceId, amount, date, label });

describe("Import statement (spec #952)", () => {
  const importButtons = (root: ParentNode) => [...root.querySelectorAll("button")].filter((b) => b.textContent?.replace(/\s+/g, " ").trim() === "Import statement");
  const onPhone = async (run: () => Promise<void>) => {
    const desk = window.matchMedia;
    window.matchMedia = ((q: string) => ({ matches: q.includes("max-width"), media: q, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
    try {
      await run();
    } finally {
      window.matchMedia = desk;
    }
  };
  /** The flow reads the Accounts before it draws. */
  const dialogText = async () => {
    for (let i = 0; i < 40 && !document.querySelector('[role="dialog"]'); i++) await wait(50);
    return document.querySelector('[role="dialog"]')?.textContent ?? "";
  };

  it("is at the top of Spend on the desk, and asks which Account", async () => {
    await putDocument(account("Checking", 0));
    await putDocument(account("Savings", 0));
    const d = await drawn("/module/money");
    const header = d.main.querySelector('[data-slot="page-header"]')!.parentElement!;
    const [button] = importButtons(header);
    expect(importButtons(d.main)).toEqual([button]);
    act(() => button!.click());
    expect(await dialogText()).toContain("Which Account");
  });

  it("is not on a phone's Spend", async () => {
    await onPhone(async () => {
      const d = await drawn("/module/money");
      expect(importButtons(d.main)).toHaveLength(0);
    });
  });

  it("is at the bottom of Look up on a phone, 44 px high, between Add transaction and Settings", async () => {
    await putDocument(account("Checking", 0));
    await onPhone(async () => {
      const d = await drawn("/module/money/look-up");
      const foot = d.main.querySelector("[data-look-up-foot]")!;
      expect([...foot.querySelectorAll("button, a")].map((e) => e.textContent?.trim())).toEqual(["Add transaction", "Import statement", "Settings"]);
      const [button] = importButtons(foot);
      expect(button!.getAttribute("data-size")).toBe("touch");
      act(() => button!.click());
      expect(await dialogText()).toContain("Import into Checking");
    });
  });
});

describe("Spend", () => {
  const rowsOf = (main: Element) => [...main.querySelectorAll("[data-spend-allowance]")];
  const rowNamed = (main: Element, name: string) => rowsOf(main).find((r) => r.querySelector("[data-spend-name]")?.textContent === name)!;
  const click = async (el: Element) => {
    act(() => (el as HTMLElement).click());
    await wait(50);
  };
  const button = (root: ParentNode, name: string) => [...root.querySelectorAll("button")].find((b) => b.textContent?.replace(/\s+/g, " ").trim() === name);

  it("shows each running Allowance with what is left, what was given, the days left counting today and how much that is a day", async () => {
    // A custom span of three days, today counted: €10.00 left is €3.33 a day, rounded down.
    const trip = await putDocument(allowanceDoc("Trip", 1_500, { period: "custom", from: todayStr(), to: addDays(todayStr(), 2) }));
    await putDocument(spendDoc(trip.id, 500));
    const d = await drawn("/module/money");
    const row = rowNamed(d.main, "Trip");
    await until(() => expect(squash(row.querySelector("[data-spend-left]")!.textContent!)).toBe(squash(eur(1_000))));
    const facts = squash(row.querySelector("[data-spend-facts]")!.textContent!);
    expect(facts).toContain(squash(`of ${eur(1_500)}`));
    expect(facts).toContain("3daysleft");
    expect(facts).toContain(squash(`${eur(333)} a day`));
  });

  it("says so on an Allowance's last day", async () => {
    await putDocument(allowanceDoc("Today only", 900, { period: "custom", from: todayStr(), to: todayStr() }));
    const d = await drawn("/module/money");
    const facts = squash(rowNamed(d.main, "Today only").querySelector("[data-spend-facts]")!.textContent!);
    expect(facts).toContain("Lastday");
    expect(facts).not.toContain("daysleft");
    expect(facts).toContain(squash(`${eur(900)} today`));
  });

  it("says an overspent Allowance ran out, in words, and shows no daily amount", async () => {
    const a = await putDocument(allowanceDoc("Eating out", 1_000));
    await putDocument(spendDoc(a.id, 1_250));
    const d = await drawn("/module/money");
    const row = rowNamed(d.main, "Eating out");
    await until(() => expect(row.textContent).toContain("Ran out"));
    const facts = squash(row.querySelector("[data-spend-facts]")!.textContent!);
    expect(facts).toContain("Ranout");
    expect(facts).not.toContain("aday");
    expect(squash(row.querySelector("[data-spend-left]")!.textContent!)).toBe(squash(eur(-250)));
  });

  it("lists only the running Allowances, not the ended or upcoming ones", async () => {
    await putDocument(allowanceDoc("Now", 1_000));
    await putDocument(allowanceDoc("Ended", 1_000, { period: "custom", from: addDays(todayStr(), -10), to: addDays(todayStr(), -1) }));
    await putDocument(allowanceDoc("Later", 1_000, { period: "custom", from: addDays(todayStr(), 1), to: addDays(todayStr(), 5) }));
    const d = await drawn("/module/money");
    expect(rowsOf(d.main).map((r) => r.querySelector("[data-spend-name]")?.textContent)).toEqual(["Now"]);
  });

  it("opens an Allowance's Spends in place, with Edit and Spend on another day, and closes them again", async () => {
    const a = await putDocument(allowanceDoc("Eating out", 30_000));
    await putDocument(spendDoc(a.id, 1_250, "Pizza"));
    const d = await drawn("/module/money");
    const row = rowNamed(d.main, "Eating out");
    const toggle = row.querySelector("button[aria-expanded]")!;
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(row.textContent).not.toContain("Pizza");
    await click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    const spends = row.querySelector("[data-spend-spends]")!;
    expect(spends.id).toBe(toggle.getAttribute("aria-controls"));
    await until(() => expect(spends.textContent).toContain("Pizza"));
    expect(button(spends, "Edit")).toBeTruthy();
    expect(button(spends, "Spend on another day")).toBeTruthy();
    await click(toggle);
    expect(row.querySelector("[data-spend-spends]")).toBeNull();
  });

  it("Spend on another day opens today's Spend form on that Allowance; Edit opens the Allowance's editor", async () => {
    const a = await putDocument(allowanceDoc("Eating out", 30_000));
    const d = await drawn("/module/money");
    const row = rowNamed(d.main, "Eating out");
    await click(row.querySelector("button[aria-expanded]")!);
    await click(button(row, "Spend on another day")!);
    let dialog = document.querySelector('[role="dialog"]')!;
    expect(dialog.querySelector("h2")?.textContent).toBe("Spend");
    expect(dialog.querySelector('[aria-label="Allowance"]')?.textContent).toContain(a.title || "Eating out");
    expect(dialog.querySelector("#sp-date")).toBeTruthy();
    act(() => document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
    await wait(50);
    await click(button(row, "Edit")!);
    dialog = document.querySelector('[role="dialog"]')!;
    expect(dialog.textContent).toContain("Edit allowance");
  });

  it("opens a Spend, tapped, to edit or delete it", async () => {
    const a = await putDocument(allowanceDoc("Eating out", 30_000));
    await putDocument(spendDoc(a.id, 1_250, "Pizza"));
    const d = await drawn("/module/money");
    const row = rowNamed(d.main, "Eating out");
    await click(row.querySelector("button[aria-expanded]")!);
    const pizza = () => [...row.querySelectorAll("[data-spend-spends] button")].find((b) => b.textContent?.includes("Pizza"));
    await until(() => expect(pizza()).toBeTruthy());
    await click(pizza()!);
    const dialog = document.querySelector('[role="dialog"]')!;
    expect(dialog.querySelector("h2")?.textContent).toBe("Edit spend");
    expect((dialog.querySelector("#sp-label") as HTMLInputElement).value).toBe("Pizza");
    expect(button(dialog, "Delete")).toBeTruthy();
  });

  describe("the pad", () => {
    const pad = () => document.querySelector("[data-pad]")!;
    const amount = () => squash(pad().querySelector("[data-pad-amount]")!.textContent!);
    const key = async (...keys: string[]) => {
      for (const k of keys) await click([...pad().querySelectorAll("button")].find((b) => (b.getAttribute("aria-label") ?? b.textContent?.trim()) === k)!);
    };
    const left = (main: Element, name: string) => squash(rowNamed(main, name).querySelector("[data-spend-left]")!.textContent!);
    const spends = async () => (await documentsTable().toArray()).filter((d) => d.type === "pocket_spend" && !d.deleted) as unknown as { allowanceId: string; amount: number; date: string; label: string }[];
    const toasts = () => document.querySelector("[data-sonner-toaster]")?.textContent ?? "";
    const labelField = () => pad().querySelector<HTMLInputElement>('input[aria-label="What it was for"]')!;
    const type = (input: HTMLInputElement, value: string) =>
      act(() => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
        input.dispatchEvent(new Event("input", { bubbles: true }));
      });
    const day = (name: string) => [...pad().querySelectorAll<HTMLElement>('[aria-label="Day"] [role="radio"]')].find((b) => b.textContent?.trim() === name)!;

    it("fills cents from the right, adds two zeros with 00 and rubs out the last digit", async () => {
      await putDocument(allowanceDoc("Eating out", 30_000));
      await drawn("/module/money");
      expect(amount()).toBe(squash(eur(0)));
      await key("1", "2", "5", "0");
      expect(amount()).toBe(squash(eur(1_250)));
      await key("Rub out", "00");
      expect(amount()).toBe(squash(eur(12_500)));
    });

    it("shows what each running Allowance would have left, and says so, in words, of one it would take over", async () => {
      await putDocument(allowanceDoc("Eating out", 30_000));
      await putDocument(allowanceDoc("Coffee", 1_000));
      const d = await drawn("/module/money");
      await key("1", "2", "5", "0");
      expect(left(d.main, "Eating out")).toBe(squash(eur(28_750)));
      expect(left(d.main, "Coffee")).toBe(squash(eur(-250)));
      expect(rowNamed(d.main, "Coffee").textContent).toContain("Goes over");
      expect(rowNamed(d.main, "Eating out").textContent).not.toContain("Goes over");
    });

    it("records the Spend on the Allowance tapped, clears the pad and offers Undo in a toast with what is left", async () => {
      const a = await putDocument(allowanceDoc("Eating out", 30_000));
      const d = await drawn("/module/money");
      await key("1", "2", "5", "0");
      await click(rowNamed(d.main, "Eating out").querySelector("button")!);
      await until(() => expect(squash(toasts())).toContain(squash(`Eating out: ${eur(28_750)} left`)));
      expect(await spends()).toEqual([expect.objectContaining({ allowanceId: a.id, amount: 1_250, date: todayStr(), label: "" })]);
      expect(amount()).toBe(squash(eur(0)));
      await until(() => expect(left(d.main, "Eating out")).toBe(squash(eur(28_750))));
      await click(button(document.querySelector("[data-sonner-toaster]")!, "Undo")!);
      await until(() => expect(left(d.main, "Eating out")).toBe(squash(eur(30_000))));
      expect(await spends()).toEqual([]);
    });

    it("dates the Spend yesterday and gives it what it was for when asked, then puts both back", async () => {
      // Started today, so yesterday falls before it: a Spend's day is free of its Allowance's period (ADR 0081).
      const a = await putDocument(allowanceDoc("Trip", 30_000, { period: "custom", from: todayStr(), to: addDays(todayStr(), 3) }));
      const d = await drawn("/module/money");
      await key("4", "00");
      type(labelField(), "Pizza");
      await click(day("Yesterday"));
      expect(day("Yesterday").getAttribute("aria-checked")).toBe("true");
      await click(rowNamed(d.main, "Trip").querySelector("button")!);
      await until(() => expect(amount()).toBe(squash(eur(0))));
      expect(await spends()).toEqual([expect.objectContaining({ allowanceId: a.id, amount: 400, date: addDays(todayStr(), -1), label: "Pizza" })]);
      expect(labelField().value).toBe("");
      expect(day("Today").getAttribute("aria-checked")).toBe("true");
    });

    it("says so when the Spend can't be saved, and keeps the amount, what it was for and the day", async () => {
      await putDocument(allowanceDoc("Eating out", 30_000));
      const d = await drawn("/module/money");
      await key("9", "9");
      type(labelField(), "Cake");
      await click(day("Yesterday"));
      const failing = vi.spyOn(IDBObjectStore.prototype, "put").mockImplementation(() => {
        throw new DOMException("The disk is full", "QuotaExceededError");
      });
      try {
        await click(rowNamed(d.main, "Eating out").querySelector("button")!);
        await until(() => expect(toasts()).toContain("wasn't saved"));
      } finally {
        failing.mockRestore();
      }
      expect(toasts()).toContain("wasn't saved");
      expect(amount()).toBe(squash(eur(99)));
      expect(labelField().value).toBe("Cake");
      expect(day("Yesterday").getAttribute("aria-checked")).toBe("true");
      expect(await spends()).toEqual([]);
    });

    it("says an overspent Allowance ran out, not that the amount keyed in goes over", async () => {
      const a = await putDocument(allowanceDoc("Coffee", 1_000));
      await putDocument(spendDoc(a.id, 1_250));
      const d = await drawn("/module/money");
      const row = rowNamed(d.main, "Coffee");
      await until(() => expect(row.textContent).toContain("Ran out"));
      await key("5", "0", "0");
      expect(left(d.main, "Coffee")).toBe(squash(eur(-750)));
      expect(row.textContent).toContain("Ran out");
      expect(row.textContent).not.toContain("Goes over");
    });

    it("with nothing keyed in, a tap still opens the Allowance's Spends", async () => {
      await putDocument(allowanceDoc("Eating out", 30_000));
      const d = await drawn("/module/money");
      await click(rowNamed(d.main, "Eating out").querySelector("button")!);
      expect(rowNamed(d.main, "Eating out").querySelector("[data-spend-spends]")).toBeTruthy();
      expect(await spends()).toEqual([]);
    });

    it("on a phone, is 44 px high to touch, what it was for included", async () => {
      const desk = window.matchMedia;
      window.matchMedia = ((q: string) => ({ matches: q.includes("max-width"), media: q, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
      try {
        await putDocument(allowanceDoc("Eating out", 30_000));
        await drawn("/module/money");
        expect(labelField().getAttribute("data-size")).toBe("touch");
      } finally {
        window.matchMedia = desk;
      }
    });

    it("in a narrow Window on the desk, is 44 px high to touch, an open Allowance's Edit and Spend on another day included", async () => {
      await putDocument(allowanceDoc("Eating out", 30_000));
      const d = await drawn("/module/money", { narrow: true });
      expect(labelField().getAttribute("data-size")).toBe("touch");
      expect(pad().querySelector('[aria-label="Day"]')!.getAttribute("data-size")).toBe("touch");
      const row = rowNamed(d.main, "Eating out");
      await click(row.querySelector("button[aria-expanded]")!);
      expect(button(row, "Edit")!.getAttribute("data-size")).toBe("touch");
      expect(button(row, "Spend on another day")!.getAttribute("data-size")).toBe("touch");
    });

    it("on the desk, what it was for is the kit's field size", async () => {
      await putDocument(allowanceDoc("Eating out", 30_000));
      await drawn("/module/money");
      expect(labelField().getAttribute("data-size")).toBe("default");
    });

    describe("from the keyboard", () => {
      /** A key pressed with focus on `on` (the page itself, the body, by default); whether the page took it. */
      const press = (k: string, { on = document.activeElement ?? document.body, ...mods }: KeyboardEventInit & { on?: Element } = {}) => {
        const e = new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true, ...mods });
        act(() => void on.dispatchEvent(e));
        return e.defaultPrevented;
      };
      const typeKeys = (...keys: string[]) => keys.forEach((k) => press(k));

      it("keys digits in, rubs out with Backspace and clears with Escape", async () => {
        await putDocument(allowanceDoc("Eating out", 30_000));
        await drawn("/module/money");
        typeKeys("1", "2", "5", "0");
        expect(amount()).toBe(squash(eur(1_250)));
        expect(press("Backspace")).toBe(true);
        expect(amount()).toBe(squash(eur(125)));
        expect(press("Escape")).toBe(true);
        expect(amount()).toBe(squash(eur(0)));
      });

      it("clears with Escape before the Hub, listening since before Money opened, would leave full screen", async () => {
        let hubSaw: boolean | undefined;
        const hub = (e: KeyboardEvent) => e.key === "Escape" && (hubSaw = e.defaultPrevented);
        window.addEventListener("keydown", hub);
        try {
          await putDocument(allowanceDoc("Eating out", 30_000));
          await drawn("/module/money");
          typeKeys("5");
          press("Escape", { on: document.body });
        } finally {
          window.removeEventListener("keydown", hub);
        }
        expect(amount()).toBe(squash(eur(0)));
        expect(hubSaw).toBe(true);
      });

      it("lets Escape through when there is nothing to clear, for the Hub's own", async () => {
        await putDocument(allowanceDoc("Eating out", 30_000));
        await drawn("/module/money");
        expect(press("Escape")).toBe(false);
      });

      it("works with focus on one of the page's buttons", async () => {
        await putDocument(allowanceDoc("Eating out", 30_000));
        const d = await drawn("/module/money");
        const row = rowNamed(d.main, "Eating out").querySelector("button")!;
        act(() => row.focus());
        typeKeys("4", "2");
        expect(amount()).toBe(squash(eur(42)));
      });

      it("does nothing while typing in a field", async () => {
        await putDocument(allowanceDoc("Eating out", 30_000));
        await drawn("/module/money");
        act(() => labelField().focus());
        expect(press("7")).toBe(false);
        expect(press("Backspace")).toBe(false);
        expect(amount()).toBe(squash(eur(0)));
      });

      it("does nothing with Ctrl, Alt or Cmd held", async () => {
        await putDocument(allowanceDoc("Eating out", 30_000));
        await drawn("/module/money");
        press("5");
        for (const mods of [{ ctrlKey: true }, { altKey: true }, { metaKey: true }]) {
          expect(press("7", mods)).toBe(false);
          expect(press("Backspace", mods)).toBe(false);
          expect(press("Escape", mods)).toBe(false);
        }
        expect(amount()).toBe(squash(eur(5)));
      });

      it("does nothing with a dialog open", async () => {
        await putDocument(allowanceDoc("Eating out", 30_000));
        const d = await drawn("/module/money");
        await click(rowNamed(d.main, "Eating out").querySelector("button")!);
        await click(button(d.main, "Edit")!);
        const dialog = document.querySelector('[role="dialog"]')!;
        expect(dialog).toBeTruthy();
        expect(press("7", { on: dialog })).toBe(false);
        // Nor from the page behind it, should focus land there.
        expect(press("7", { on: document.body })).toBe(false);
        expect(amount()).toBe(squash(eur(0)));
      });

      it("does nothing with a menu or the palette open", async () => {
        await putDocument(allowanceDoc("Eating out", 30_000));
        await drawn("/module/money");
        // A menu and the palette are portalled into the body, as the kit's DropdownMenu and CommandDialog are.
        for (const role of ["menu", "dialog"]) {
          const open = document.body.appendChild(document.createElement("div"));
          open.setAttribute("role", role);
          const item = open.appendChild(document.createElement("button"));
          expect(press("7", { on: item })).toBe(false);
          expect(press("7", { on: document.body })).toBe(false);
          open.remove();
        }
        expect(amount()).toBe(squash(eur(0)));
      });

      it("does nothing when Money's Window is not the focused one", async () => {
        await putDocument(allowanceDoc("Eating out", 30_000));
        await drawn("/module/money", { inView: false });
        expect(press("7", { on: document.body })).toBe(false);
        expect(amount()).toBe(squash(eur(0)));
      });

      it("does nothing with focus outside Money's Window", async () => {
        await putDocument(allowanceDoc("Eating out", 30_000));
        await drawn("/module/money", { inWindow: true });
        const win = document.querySelector("[data-window]")!;
        const outside = document.body.appendChild(document.createElement("button"));
        expect(press("7", { on: outside })).toBe(false);
        expect(amount()).toBe(squash(eur(0)));
        expect(press("7", { on: win })).toBe(true);
        expect(amount()).toBe(squash(eur(7)));
      });

      it("leaves Enter to the focused button", async () => {
        await putDocument(allowanceDoc("Eating out", 30_000));
        await drawn("/module/money");
        const seven = [...pad().querySelectorAll("button")].find((b) => b.textContent?.trim() === "7")!;
        act(() => seven.focus());
        expect(press("Enter")).toBe(false);
        expect(amount()).toBe(squash(eur(0)));
      });

      it("after a Spend, puts focus on the pad's amount, cleared for the next, and announces the Allowance and what is left", async () => {
        await putDocument(allowanceDoc("Eating out", 30_000));
        const d = await drawn("/module/money");
        typeKeys("1", "2", "5", "0");
        const row = rowNamed(d.main, "Eating out").querySelector("button")!;
        act(() => row.focus());
        await click(row);
        await until(() => expect(document.activeElement).toBe(pad().querySelector("[data-pad-amount]")));
        expect(amount()).toBe(squash(eur(0)));
        const said = () => [...document.querySelectorAll('[aria-live="polite"], [role="status"]')].map((r) => squash(r.textContent ?? "")).join(" ");
        await until(() => expect(said()).toContain(squash(`Eating out: ${eur(28_750)} left`)));
      });

      it("after a Spend that fails, leaves focus where it was", async () => {
        await putDocument(allowanceDoc("Eating out", 30_000));
        const d = await drawn("/module/money");
        typeKeys("9");
        const row = rowNamed(d.main, "Eating out").querySelector("button")!;
        act(() => row.focus());
        const failing = vi.spyOn(IDBObjectStore.prototype, "put").mockImplementation(() => {
          throw new DOMException("The disk is full", "QuotaExceededError");
        });
        try {
          await click(row);
          // Saving is refused until it has failed: under load that can take longer than a fixed wait.
          await until(() => expect(toasts()).toContain("wasn't saved"));
        } finally {
          failing.mockRestore();
        }
        expect(document.activeElement).toBe(row);
      });
    });

    it("is not there when no Allowance is running", async () => {
      await putDocument(allowanceDoc("Ended", 1_000, { period: "custom", from: addDays(todayStr(), -10), to: addDays(todayStr(), -1) }));
      await drawn("/module/money");
      expect(document.querySelector("[data-pad]")).toBeNull();
    });
  });

  it("with no Allowance running, offers New allowance", async () => {
    await putDocument(allowanceDoc("Ended", 1_000, { period: "custom", from: addDays(todayStr(), -10), to: addDays(todayStr(), -1) }));
    const d = await drawn("/module/money");
    expect(rowsOf(d.main)).toEqual([]);
    await click(button(d.main, "New allowance")!);
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain("New allowance");
  });

  it("on the desk, offers Transaction, Price and Receipt under Not Pocket?", async () => {
    await putDocument(allowanceDoc("Eating out", 30_000));
    const d = await drawn("/module/money");
    const row = d.main.querySelector("[data-spend-not-pocket]")!;
    expect(row.textContent).toContain("Not Pocket?");
    expect([...row.querySelectorAll("button")].map((b) => b.textContent?.trim())).toEqual(["Transaction", "Price", "Receipt"]);
    await click(button(row, "Receipt")!);
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain("receipt");
  });

  it("on a phone, has no Not Pocket? row: Capture offers them", async () => {
    const desk = window.matchMedia;
    window.matchMedia = ((q: string) => ({ matches: q.includes("max-width"), media: q, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
    try {
      await putDocument(allowanceDoc("Eating out", 30_000));
      const d = await drawn("/module/money");
      expect(rowsOf(d.main)).toHaveLength(1);
      expect(d.main.querySelector("[data-spend-not-pocket]")).toBeNull();
    } finally {
      window.matchMedia = desk;
    }
  });
});

describe("Spend's figures on the desk", () => {
  const figures = (main: Element) => main.querySelector("[data-spend-figures]");
  const rowsOf = (main: Element) => [...main.querySelectorAll("[data-spend-allowance]")];
  const cardTitles = (main: Element) => [...(figures(main)?.querySelectorAll("[data-spend-card]") ?? [])].map((c) => c.querySelector("[data-spend-card-title]")?.textContent);
  /** Waits until the figures have read what was put (the store answers later on a busy machine). */
  const settled = (main: Element, text: string) => until(() => expect(squash(figures(main)?.textContent ?? "")).toContain(squash(text)));
  /** A salary paid three months running: a Recurring series, so one is due (income, so this month's spending is only the food). */
  const salary = (accountId: string) => [-88, -58, -28].map((n) => ({ ...spend(250_000, "", accountId), kind: "income", date: addDays(todayStr(), n), payee: "Employer" }));

  it("beside Spend: net worth and how it moved over 30 days, Budget used, Upcoming bills and Budget this month, as their Cards show them", async () => {
    await putDocument(allowanceDoc("Eating out", 30_000));
    const current = await putDocument(account("Current", 400_000));
    for (const d of [category("food", 30_000), spend(12_000, "food", current.id), ...salary(current.id)]) await putDocument(d);
    const d = await drawn("/module/money");
    await settled(d.main, "Employer");
    const box = figures(d.main)!;
    const text = squash(box.textContent!);
    expect(text).toContain(squash(`Net worth${eur(400_000 - 12_000 + 750_000)}`));
    // Thirty days ago the last salary and the food were still to come.
    expect(squash(box.querySelector("[data-net-worth-move]")!.textContent!)).toBe(squash(`Up ${eur(238_000)} in 30 days`));
    expect(box.querySelector("[data-net-worth-trend] polyline")).not.toBeNull();
    expect(text).toContain(squash(`Budget used${eur(12_000)} of ${eur(30_000)}`));
    expect(cardTitles(d.main)).toEqual(["Upcoming bills", "Budget this month"]);
    expect(box.textContent).toContain("Employer");
    expect(box.textContent).toContain("food");
    // The Allowances and the pad are still there, beside them.
    expect(rowsOf(d.main)).toHaveLength(1);
    expect(d.main.querySelector("[data-pad]")).not.toBeNull();
  });

  it("heads each Card one level under the section's heading", async () => {
    await putDocument(account("Current", 100));
    const d = await drawn("/module/money");
    await settled(d.main, "Net worth");
    const box = figures(d.main)!;
    expect(box.querySelector("h2")?.textContent).toBe("This month");
    expect([...box.querySelectorAll("[data-spend-card] h3")].map((h) => h.textContent)).toEqual(["Upcoming bills", "Budget this month"]);
  });

  it("a Card that throws breaks only itself: Spend, its pad and the other Card stay", async () => {
    await putDocument(allowanceDoc("Eating out", 30_000));
    await putDocument(account("Current", 100));
    const broken = apps.map((a) => ({
      ...a,
      cards: a.cards?.map((c) =>
        c.id === "ledger.dues"
          ? {
              ...c,
              component: () => {
                throw new Error("broken Card");
              },
            }
          : c,
      ),
    }));
    initApps(broken);
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const d = await drawn("/module/money");
      await settled(d.main, "load");
      expect(figures(d.main)!.querySelector("[role=alert]")?.textContent).toContain("This card couldn't load.");
      expect(cardTitles(d.main)).toEqual(["Upcoming bills", "Budget this month"]);
      expect(rowsOf(d.main)).toHaveLength(1);
      expect(d.main.querySelector("[data-pad]")).not.toBeNull();
    } finally {
      quiet.mockRestore();
      initApps(apps);
    }
  });

  it("with no Accounts yet has no net worth and no bills, and with no Targets Budget used shows what was spent", async () => {
    await putDocument(allowanceDoc("Eating out", 30_000));
    for (const d of [category("food", 0), spend(700, "food")]) await putDocument(d);
    const d = await drawn("/module/money");
    await settled(d.main, `${eur(700)} spent`);
    const text = squash(figures(d.main)!.textContent!);
    expect(text).not.toContain("Networth");
    expect(text).toContain(squash(`Budget used${eur(700)} spent`));
    expect(cardTitles(d.main)).toEqual(["Budget this month"]);
  });

  it("are there with no Allowance running too", async () => {
    await putDocument(account("Current", 100));
    const d = await drawn("/module/money");
    await settled(d.main, "Net worth");
    expect(squash(figures(d.main)!.textContent!)).toContain(squash(`Net worth${eur(100)}`));
  });

  it("on a phone, are not on Spend: they are on Look up", async () => {
    const desk = window.matchMedia;
    window.matchMedia = ((q: string) => ({ matches: q.includes("max-width"), media: q, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
    try {
      await putDocument(allowanceDoc("Eating out", 30_000));
      await putDocument(account("Current", 100));
      const d = await drawn("/module/money");
      expect(rowsOf(d.main)).toHaveLength(1);
      expect(figures(d.main)).toBeNull();
    } finally {
      window.matchMedia = desk;
    }
  });
});

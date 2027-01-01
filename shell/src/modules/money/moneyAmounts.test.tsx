// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { act, type ComponentType, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router";
import { addDays, documentsTable, initApps, putDocument, todayStr, type AppManifest, type Document } from "@lifeline/core";
import { TooltipProvider } from "@lifeline/ui";
import { amountCount, amountsOutsideFace } from "../../test/amounts";

// Every amount in every place of Money is drawn in the amounts' face (spec #953),
// so a look names that face in one token and no place is left behind.

let apps: AppManifest[] = [];
let moneyShell: typeof import("./MoneyModule").moneyShell;
let root: Root | null = null;

beforeAll(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
  Element.prototype.scrollIntoView = () => {};
  globalThis.ResizeObserver = class {
    observe() {}
    disconnect() {}
    unobserve() {}
  } as unknown as typeof ResizeObserver;
  const [{ ledgerApp }, { pocketApp }, { pricesApp }] = await Promise.all([import("@lifeline/app-ledger"), import("@lifeline/app-pocket"), import("@lifeline/app-prices")]);
  apps = [ledgerApp, pocketApp, pricesApp];
  initApps(apps);
  ({ moneyShell } = await import("./MoneyModule"));
}, 180_000);

const today = todayStr();
const month = today.slice(0, 7);

/** A Workspace with something in every place: accounts, a Category over its Target, a bill, Allowances and prices. */
const DOCS = [
  { id: "acc", type: "ledger_account", title: "Current", flavor: "checking", openingBalance: 1_234_500, archived: false },
  { id: "food", type: "ledger_category", title: "Food", kind: "expense", group: "", target: 30_000, accumulating: false },
  { id: "fun", type: "ledger_category", title: "Fun", kind: "expense", group: "", target: 500, accumulating: true },
  { id: "pay", type: "ledger_category", title: "Pay", kind: "income", group: "", target: 200_000, accumulating: false },
  ...[0, 30, 60, 90].map((ago, i) => ({ id: `rent${i}`, type: "ledger_transaction", title: "", kind: "expense", date: addDays(today, -ago - 1), amount: 90_000, categoryId: "food", accountId: "acc", payee: "Landlord" })),
  { id: "salary", type: "ledger_transaction", title: "", kind: "income", date: today, amount: 210_000, categoryId: "pay", accountId: "acc", payee: "Employer" },
  { id: "loose", type: "ledger_transaction", title: "", kind: "expense", date: today, amount: 1_250, categoryId: "", accountId: "acc", payee: "Shop" },
  // The same payee, filed once: Categorize suggests its Category.
  { id: "filed", type: "ledger_transaction", title: "", kind: "expense", date: addDays(today, -40), amount: 100, categoryId: "fun", accountId: "acc", payee: "Shop" },
  { id: "now", type: "pocket_allowance", title: "Eating out", name: "Eating out", period: "month", from: `${month}-01`, to: "", amount: 5_000 },
  { id: "old", type: "pocket_allowance", title: "Books", name: "Books", period: "custom", from: addDays(today, -40), to: addDays(today, -33), amount: 2_000 },
  // Ended and not renewed yet: Spend's Card offers it.
  { id: "ended", type: "pocket_allowance", title: "Gym", name: "Gym", period: "month", from: `${addDays(`${month}-01`, -1).slice(0, 7)}-01`, to: "", amount: 4_000 },
  { id: "sp", type: "pocket_spend", title: "", allowanceId: "now", amount: 1_200, date: today, label: "lunch" },
  { id: "milk", type: "price_product", title: "Oat milk", dimension: "volume", unit: "l" },
  { id: "shop", type: "price_shop", title: "Lidl" },
  { id: "corner", type: "price_shop", title: "Corner" },
  { id: "r1", type: "price_receipt", title: "", shopId: "shop", date: addDays(today, -20), total: 300, noticed: false, branch: "" },
  { id: "r2", type: "price_receipt", title: "", shopId: "corner", date: addDays(today, -2), total: 500, noticed: false, branch: "" },
  { id: "r3", type: "price_receipt", title: "", shopId: "shop", date: addDays(today, -1), total: 200, noticed: false, branch: "" },
  { id: "l3", type: "price_line", title: "", receiptId: "r3", productId: "milk", amount: 1, price: 200, label: "Oat", promo: false },
  { id: "l1", type: "price_line", title: "", receiptId: "r1", productId: "milk", amount: 1, price: 150, label: "Oat", promo: false },
  { id: "l2", type: "price_line", title: "", receiptId: "r2", productId: "milk", amount: 1, price: 250, label: "Oat", promo: false },
];

beforeAll(async () => {
  for (const d of DOCS) await putDocument(d as unknown as Parameters<typeof putDocument>[0]);
});
afterAll(() => documentsTable().clear());
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = "";
});

const wait = (ms: number) => act(() => new Promise<void>((r) => setTimeout(r, ms)));

async function draw(node: ReactNode, at = "/") {
  root = createRoot(document.body.appendChild(document.createElement("div")));
  act(() =>
    root!.render(
      <MemoryRouter initialEntries={[at]}>
        <TooltipProvider>{node}</TooltipProvider>
      </MemoryRouter>,
    ),
  );
  await wait(150);
}

/** Waits, up to ten seconds, for what a lazy chunk or a live query brings: a busy runner is slow to. */
async function until(ready: () => unknown) {
  for (let i = 0; i < 200 && !ready(); i++) await wait(50);
}
const shown = (selector: string) => until(() => document.querySelector(selector));

/** An App's screen at an address, its lazy chunk loaded. */
async function screen(id: string, at = "/", path = "*") {
  const Screen = apps.flatMap((a) => a.screens ?? []).find((s) => s.id === id)!.component;
  await draw(
    <Routes>
      <Route path={path} element={<Screen />} />
    </Routes>,
    at,
  );
  await wait(150);
}

const press = async (find: () => Element | null | undefined) => {
  await until(find);
  const el = find();
  expect(el).toBeTruthy();
  await act(async () => (el as HTMLElement).click());
  await wait(50);
};
const button = (name: string) => [...document.querySelectorAll("button")].find((b) => (b.getAttribute("aria-label") ?? b.textContent ?? "").trim() === name);

/** The Cards of Money's Apps that show no amount with these Documents: every other one must. */
const NO_AMOUNT = ["ledger.quickadd"];

const check = async () => {
  await until(() => amountCount() > 0);
  expect(amountCount()).toBeGreaterThan(0);
  expect(amountsOutsideFace()).toEqual([]);
};

describe("amounts on Money's places are in the amounts' face", { timeout: 30_000 }, () => {
  it.each(["", "overview", "look-up"])("Money's own page /%s", async (page) => {
    const Page = moneyShell.pages.find((p) => p.path === page)!.component;
    await draw(<Page />);
    await check();
  });

  it("Spend, an Allowance open and an amount keyed in", async () => {
    const Page = moneyShell.pages.find((p) => p.path === "")!.component;
    await draw(<Page />);
    await press(() => document.querySelector("[data-spend-allowance] > button"));
    await check();
    await press(() => button("5"));
    await check();
  });

  it("what Spend again, Renew and the month's figures beside Spend show", async () => {
    const Page = moneyShell.pages.find((p) => p.path === "")!.component;
    await draw(<Page />);
    for (const at of ["[data-spend-again-entry]", "[data-spend-renew]", "[data-net-worth-move]", "[data-spend-figures] dl", "[data-spend-card]"]) {
      await until(() => document.querySelector(at) && amountCount(document.querySelector(at)!) > 0);
      const part = document.querySelector(at)!;
      expect(part, at).toBeTruthy();
      expect(amountCount(part), at).toBeGreaterThan(0);
      expect(amountsOutsideFace(part), at).toEqual([]);
    }
  });

  it("Categorize: the Transaction shown, each Category's figure and the waiting list", async () => {
    await screen("ledger.categorize");
    for (const at of ["[data-categorize-card]", "[data-categorize-suggested]", "[data-categorize-choices]", "[data-categorize-list]"]) {
      await until(() => document.querySelector(at) && amountCount(document.querySelector(at)!) > 0);
      const part = document.querySelector(at)!;
      expect(part, at).toBeTruthy();
      expect(amountCount(part), at).toBeGreaterThan(0);
      expect(amountsOutsideFace(part), at).toEqual([]);
    }
    await check();
  });

  it.each(["transactions", "accounts", "rules", "recurring"])("Transactions, the %s tab", async (tab) => {
    await screen("ledger.register", `/?tab=${tab}`);
    if (tab === "rules") expect(amountsOutsideFace()).toEqual([]);
    else await check();
  });

  it("Targets, a Category on the pad", async () => {
    await screen("ledger.budget");
    await press(() => document.querySelector("[data-target-choose]"));
    await check();
  });

  it.each(["overview", "categories", "budget", "recurring"])("Reports, the %s tab", async (tab) => {
    await screen("ledger.reports", `/?tab=${tab}`);
    await check();
  });

  it("Pocket, and an Allowance opened", async () => {
    await screen("pocket.home");
    await check();
    await press(() => button("Open Eating out"));
    await check();
  });

  it.each(["products", "receipts", "change", "overview"])("Prices, the %s tab", async (tab) => {
    await screen("prices.home", `/?tab=${tab}`);
    await check();
  });

  // A look names its titles' font and weight in tokens only `title-face` reads.
  it.each([["ledger.categorize"], ["ledger.budget"], ["ledger.register"], ["ledger.reports"], ["pocket.home"], ["prices.home"], ["prices.product", "/milk", "/:id"]])("the title of %s is in the look's title face", async (...[id, at, path]: string[]) => {
    await screen(id!, at, path);
    await shown("h1");
    const titles = [...document.querySelectorAll("h1")];
    expect(titles).toHaveLength(1);
    expect(titles[0]!.className).toContain("title-face");
  });

  it("a Product's page", async () => {
    await screen("prices.product", "/milk", "/:id");
    await check();
  });

  it("the Overview's Cards and every Card of Money's Apps", async () => {
    for (const card of apps.flatMap((a) => a.cards ?? [])) {
      const Card = card.component as ComponentType<{ settings: Record<string, unknown>; configure: () => void }>;
      await draw(<Card settings={{ product: "milk" }} configure={() => {}} />);
      await until(() => amountCount() > 0 || NO_AMOUNT.includes(card.id));
      expect(amountCount() > 0, card.id).toBe(!NO_AMOUNT.includes(card.id));
      expect(amountsOutsideFace(), card.id).toEqual([]);
      act(() => root!.unmount());
      root = null;
      document.body.innerHTML = "";
    }
  });

  it.each(["acc", "food", "rent0", "now", "milk", "r1"])("the Peek of %s", async (id) => {
    const doc = DOCS.find((d) => d.id === id)!;
    const Peek = apps.flatMap((a) => a.types ?? []).find((t) => t.id === doc.type)!.peekEdit!;
    await draw(<Peek doc={doc as unknown as Document} />);
    await check();
  });

  it.each([
    ["ledger.register", "/?tab=accounts", "Reconcile"],
    ["pocket.home", "/", "Spend"],
  ])("a dialog over %s", async (id, at, opens) => {
    await screen(id, at);
    await press(() => button(opens));
    await until(() => document.querySelector("[role=dialog]") && amountCount(document.querySelector("[role=dialog]")!) > 0);
    const dialog = document.querySelector("[role=dialog]")!;
    expect(amountCount(dialog)).toBeGreaterThan(0);
    expect(amountsOutsideFace(dialog)).toEqual([]);
  });
});

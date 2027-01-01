import { expect, type Page } from "@playwright/test";
import { test } from "./support/test";
import { inCore } from "./support/core";

/**
 * Money's Spend with the pad (spec #948): key in an amount, tap the Allowance
 * it came from, and Undo takes it back. What would be left, the label, the
 * day and a failed save are `MoneyModule.test.tsx`'s.
 */

async function workLocally(page: Page) {
  const local = page.getByRole("button", { name: "Work locally" });
  await local.waitFor({ timeout: 3000 }).then(() => local.click(), () => {});
}

/** Running Allowances of this month, each given `amount` cents, one per name, and no others (the seed's are removed). */
async function allowances(page: Page, names: string[], amount = 30_000) {
  await inCore(
    page,
    async (core, { names, amount }) => {
      for (const a of await core.documentsOf("pocket_allowance")) await core.removeDocument(a.id);
      const from = `${core.todayStr().slice(0, 7)}-01`;
      for (const name of names) await core.putDocument({ type: "pocket_allowance", title: "", name, period: "month", from, to: "", amount, emoji: "", color: "" });
    },
    { names, amount },
  );
}

const key = async (page: Page, keys: string[]) => {
  const pad = page.locator("[data-pad]");
  for (const k of keys) await pad.getByRole("button", { name: k, exact: true }).click();
};

test("key in an amount, take it from an Allowance, then undo it", async ({ page }) => {
  await page.goto("/module/money");
  await workLocally(page);
  await allowances(page, ["Eating out"]);
  const main = page.locator("main");
  const row = main.locator("[data-spend-allowance]").filter({ hasText: "Eating out" });
  await expect(row.locator("[data-spend-left]")).toHaveText("€300.00");

  await key(page, ["1", "2", "5", "0"]);
  await expect(page.locator("[data-pad-amount]")).toHaveText("€12.50");
  await expect(row.locator("[data-spend-left]")).toHaveText("€287.50");
  await row.getByRole("button").first().click();

  const toast = page.locator("[data-sonner-toast]").filter({ hasText: "Eating out: €287.50 left" });
  await expect(toast).toBeVisible();
  await expect(page.locator("[data-pad-amount]")).toHaveText("€0.00");
  await expect(row.locator("[data-spend-left]")).toHaveText("€287.50");

  await toast.getByRole("button", { name: "Undo" }).click();
  await expect(row.locator("[data-spend-left]")).toHaveText("€300.00");
});

test("from the keyboard: type the amount, Enter on an Allowance takes it, and focus goes back to the pad", async ({ page }) => {
  await page.goto("/module/money");
  await workLocally(page);
  await allowances(page, ["Eating out"]);
  const main = page.locator("main");
  const row = main.locator("[data-spend-allowance]").filter({ hasText: "Eating out" });
  const amount = page.locator("[data-pad-amount]");
  await expect(row.locator("[data-spend-left]")).toHaveText("€300.00");

  // The Window takes the keys once it is the focused one.
  await page.getByRole("region", { name: "Money", exact: true }).locator("[data-window-bar]").click({ position: { x: 20, y: 10 } });
  for (const k of ["1", "2", "5", "0", "9"]) await page.keyboard.press(k);
  await page.keyboard.press("Backspace");
  await expect(amount).toHaveText("€12.50");

  // Nothing while typing in a field.
  await page.getByRole("textbox", { name: "What it was for" }).fill("Lunch");
  await page.keyboard.press("7");
  await expect(amount).toHaveText("€12.50");

  const take = row.getByRole("button").first();
  await take.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("[data-sonner-toast]").filter({ hasText: "Eating out: €287.50 left" })).toBeVisible();
  await expect(amount).toHaveText("€0.00");
  await expect(amount).toBeFocused();

  await page.keyboard.press("3");
  await expect(amount).toHaveText("€0.03");
  await page.keyboard.press("Escape");
  await expect(amount).toHaveText("€0.00");
});

test("on a phone, four Allowances and the whole pad fit above the Phone dock, and a Spend is one tap", { tag: "@phone" }, async ({ page }) => {
  await page.setViewportSize({ width: 400, height: 800 });
  await page.goto("/module/money");
  await workLocally(page);
  await allowances(page, ["Eating out", "Coffee", "Groceries", "Transport"]);
  const main = page.locator("main");
  const rows = main.locator("[data-spend-allowance]");
  await expect(rows).toHaveCount(4);

  // Nothing scrolled: the four rows and every part of the pad are on screen, the pad right above the dock.
  const pad = page.locator("[data-pad]");
  for (const one of [...(await rows.all()), pad]) await expect(one).toBeInViewport({ ratio: 1 });
  const dock = await page.locator("[data-module-tabs]").boundingBox();
  const padBox = (await pad.boundingBox())!;
  expect(padBox.y + padBox.height).toBeLessThanOrEqual(dock!.y + 1);
  expect(dock!.y - (padBox.y + padBox.height)).toBeLessThan(24);
  // The pad covers none of them: the last row ends above its top.
  const last = (await rows.last().boundingBox())!;
  expect(last.y + last.height).toBeLessThanOrEqual(padBox.y);

  await key(page, ["4", "00"]);
  await rows.filter({ hasText: "Coffee" }).getByRole("button").first().click();
  await expect(page.locator("[data-sonner-toast]").filter({ hasText: "Coffee: €296.00 left" })).toBeVisible();
  await expect(page.locator("[data-pad-amount]")).toHaveText("€0.00");
});

test("on a short phone screen the pad is not pinned, and an Allowance can be tapped", { tag: "@phone" }, async ({ page }) => {
  // A phone on its side: too short for the pad and the Allowances both, so the page scrolls as one.
  await page.setViewportSize({ width: 667, height: 375 });
  await page.goto("/module/money");
  await workLocally(page);
  await allowances(page, ["Eating out", "Coffee", "Groceries", "Transport"]);
  const rows = page.locator("main [data-spend-allowance]");
  await expect(rows).toHaveCount(4);

  await rows.first().getByRole("button").first().click();
  await expect(rows.first().locator("[data-spend-spends]")).toBeVisible();

  // The last one, scrolled to, is above the pad, not under it.
  const last = rows.last().getByRole("button").first();
  await last.scrollIntoViewIfNeeded();
  const [row, pad] = [(await last.boundingBox())!, (await page.locator("[data-pad]").boundingBox())!];
  expect(row.y + row.height <= pad.y || row.y >= pad.y + pad.height).toBe(true);
  await last.click();
  await expect(rows.last().locator("[data-spend-spends]")).toBeVisible();
});

/** Labelled Spends on the named Allowance, `times` each, dated days ago. */
async function labelledSpends(page: Page, allowance: string, spends: { label: string; amount: number; times: number }[]) {
  await inCore(
    page,
    async (core, { allowance, spends }) => {
      const a = (await core.documentsOf("pocket_allowance")).find((d) => (d as unknown as { name: string }).name === allowance)!;
      for (const { label, amount, times } of spends)
        for (let i = 0; i < times; i++) await core.putDocument({ type: "pocket_spend", title: "", allowanceId: a.id, amount, date: core.addDays(core.todayStr(), -1 - i), label });
    },
    { allowance, spends },
  );
}

test("Spend again: one tap records the Spend, Undo removes it; a Window shows three, full screen five", async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 680 });
  await page.goto("/module/money");
  await workLocally(page);
  await allowances(page, ["Eating out"]);
  await labelledSpends(page, "Eating out", [
    { label: "Lunch", amount: 1250, times: 6 },
    { label: "Coffee", amount: 350, times: 5 },
    { label: "Cinema", amount: 900, times: 4 },
    { label: "Pizza", amount: 1500, times: 3 },
    { label: "Books", amount: 2000, times: 2 },
    { label: "Taxi", amount: 1800, times: 1 },
  ]);
  const main = page.locator("main");
  const entries = main.locator("[data-spend-again-entry]");
  const left = main.locator("[data-spend-allowance]").filter({ hasText: "Eating out" }).locator("[data-spend-left]");
  await expect(left).toHaveText("€68.50");
  await expect(entries.filter({ visible: true })).toHaveCount(3);
  await expect(entries.first()).toHaveText(/Lunch.*€12\.50/);

  await entries.first().click();
  const toast = page.locator("[data-sonner-toast]").filter({ hasText: "Lunch, Eating out: €56.00 left" });
  await expect(toast).toBeVisible();
  await expect(left).toHaveText("€56.00");
  await expect(entries.first()).toBeFocused();
  await toast.getByRole("button", { name: "Undo" }).click();
  await expect(left).toHaveText("€68.50");

  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(entries.filter({ visible: true })).toHaveCount(5);
});

test("Spend again: two on a phone, and the pad stays right above the Phone dock", { tag: "@phone" }, async ({ page }) => {
  await page.setViewportSize({ width: 400, height: 800 });
  await page.goto("/module/money");
  await workLocally(page);
  await allowances(page, ["Eating out"]);
  await labelledSpends(page, "Eating out", [
    { label: "Lunch", amount: 1250, times: 3 },
    { label: "Coffee", amount: 350, times: 2 },
    { label: "Cinema", amount: 900, times: 1 },
  ]);
  const entries = page.locator("main [data-spend-again-entry]");
  await expect(entries.filter({ visible: true })).toHaveCount(2);
  for (const e of await entries.filter({ visible: true }).all()) expect((await e.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  const pad = (await page.locator("[data-pad]").boundingBox())!;
  const dock = (await page.locator("[data-module-tabs]").boundingBox())!;
  expect(dock.y - (pad.y + pad.height)).toBeLessThan(24);
  expect(pad.y + pad.height).toBeLessThanOrEqual(dock.y + 1);
});

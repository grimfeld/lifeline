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

  await key(page, ["4", "00"]);
  await rows.filter({ hasText: "Coffee" }).getByRole("button").first().click();
  await expect(page.locator("[data-sonner-toast]").filter({ hasText: "Coffee: €296.00 left" })).toBeVisible();
  await expect(page.locator("[data-pad-amount]")).toHaveText("€0.00");
});

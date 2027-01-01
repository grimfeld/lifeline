import { expect, type Page } from "@playwright/test";
import { test } from "./support/test";

/**
 * Money's places on a phone (spec #947, ADR 0150): one row of equal tabs
 * above the Phone bar, ending with Look up, which leads to every other place
 * and stays marked on it. Which paths mark it, and what Look up lists, are
 * `MoneyModule.test.tsx`'s.
 */

async function workLocally(page: Page) {
  const local = page.getByRole("button", { name: "Work locally" });
  await local.waitFor({ timeout: 3000 }).then(() => local.click(), () => {});
}

test("on a phone, Look up opens a place of Money's and stays marked there", { tag: "@phone" }, async ({ page }) => {
  await page.goto("/module/money/overview");
  await workLocally(page);
  const row = page.locator("[data-module-tabs]");
  await expect(row.getByRole("link")).toHaveText([/^Categorize/, "Targets", "Look up"]);

  await row.getByRole("link", { name: "Look up" }).click();
  await expect(page).toHaveURL(/\/module\/money\/look-up$/);
  const main = page.locator("main");
  await expect(main.getByText("Budget used")).toBeVisible();

  await main.getByRole("link", { name: "Accounts" }).click();
  await expect(page).toHaveURL(/\/app\/ledger\?tab=accounts$/);
  // A phone's tabs are a select (CODING_STANDARDS § Layout): it reads the tab Look up opened.
  await expect(page.getByRole("combobox", { name: "View" })).toHaveText("Accounts");
  await expect(row.getByRole("link", { name: "Look up" })).toHaveAttribute("aria-current", "page");
});

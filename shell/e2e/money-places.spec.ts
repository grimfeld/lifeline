import { expect, type Page } from "@playwright/test";
import { test } from "./support/test";
import { inCore } from "./support/core";

/**
 * Money's places on a phone (spec #947, ADR 0150): one row of equal tabs
 * above the Phone bar, ending with Look up, which leads to every other place
 * and stays marked on it. Which paths mark it, and what Look up lists, are
 * `MoneyModule.test.tsx`'s, as are Spend's figures and its desk-only row.
 */

async function workLocally(page: Page) {
  const local = page.getByRole("button", { name: "Work locally" });
  await local.waitFor({ timeout: 3000 }).then(() => local.click(), () => {});
}

test("on a phone, Look up opens a place of Money's and stays marked there", { tag: "@phone" }, async ({ page }) => {
  await page.goto("/module/money/overview");
  await workLocally(page);
  const row = page.locator("[data-module-tabs]");
  await expect(row.getByRole("link")).toHaveText(["Spend", /^Categorize/, "Targets", "Look up"]);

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

test("on a phone, Money opens on Spend, and an Allowance opens its Spends in place", { tag: "@phone" }, async ({ page }) => {
  await page.goto("/module/money");
  await workLocally(page);
  await inCore(
    page,
    async (core) => {
      const today = core.todayStr();
      const a = await core.putDocument({ type: "pocket_allowance", title: "", name: "Lunch money", period: "month", from: `${today.slice(0, 7)}-01`, to: "", amount: 30_000, emoji: "", color: "" });
      await core.putDocument({ type: "pocket_spend", title: "", allowanceId: a.id, date: today, amount: 1_250, label: "Falafel" });
    },
    undefined,
  );
  const row = page.locator("[data-module-tabs]");
  await expect(row.getByRole("link", { name: "Spend" })).toHaveAttribute("aria-current", "page");
  const main = page.locator("main");
  await expect(main.getByRole("heading", { name: "Spend", level: 1 })).toBeVisible();
  await expect(main.getByText("Not Pocket?")).toHaveCount(0);

  const lunch = main.locator("[data-spend-allowance]").filter({ hasText: "Lunch money" });
  await lunch.getByRole("button", { expanded: false }).click();
  await lunch.getByRole("button", { name: /Falafel/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "Edit spend" })).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Delete" })).toBeVisible();
});

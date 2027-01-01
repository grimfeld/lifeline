import { expect, type Page } from "@playwright/test";
import { test } from "./support/test";
import { inCore } from "./support/core";

/**
 * Renew and Renew all from Money's Spend (spec #949): one flow at the desk,
 * and the phone's layout with several ended Allowances. What is listed, focus,
 * and a failed renewal are `MoneyRenew.test.tsx`'s.
 */

async function workLocally(page: Page) {
  const local = page.getByRole("button", { name: "Work locally" });
  await local.waitFor({ timeout: 3000 }).then(() => local.click(), () => {});
}

/** Only these Allowances (the seed's are removed): `running` of this month, `ended` of last month. */
async function allowances(page: Page, running: string[], ended: string[]) {
  await inCore(
    page,
    async (core, { running, ended }) => {
      for (const a of await core.documentsOf("pocket_allowance")) await core.removeDocument(a.id);
      const from = `${core.todayStr().slice(0, 7)}-01`;
      const before = `${core.addDays(from, -1).slice(0, 7)}-01`;
      const add = (name: string, start: string) => core.putDocument({ type: "pocket_allowance", title: "", name, period: "month", from: start, to: "", amount: 30_000, emoji: "", color: "" });
      for (const name of running) await add(name, from);
      for (const name of ended) await add(name, before);
    },
    { running, ended },
  );
}

test("with nothing running, Renew all makes this month's Allowances, ready to take a Spend", async ({ page }) => {
  await page.goto("/module/money");
  await workLocally(page);
  await allowances(page, [], ["Coffee", "Eating out"]);
  const main = page.locator("main");
  await expect(main.getByRole("button", { name: "New allowance" })).toBeVisible();

  await main.getByRole("button", { name: "Renew all" }).click();
  await expect(page.locator("[data-sonner-toast]").filter({ hasText: "Renewed 2 allowances" })).toBeVisible();
  await expect(main.locator("[data-spend-renew]")).toHaveCount(0);
  await expect(main.locator("[data-spend-allowance]")).toHaveCount(2);
  await expect(main.locator("[data-spend-allowance] > button").first()).toBeFocused();
  await expect(page.locator("[data-pad]")).toBeVisible();
});

test("on a phone, ended Allowances scroll above the pad, which stays on the dock, with thumb-sized Renew and no sideways scrolling", { tag: "@phone" }, async ({ page }) => {
  const long = "A very long allowance name that goes on and on Donaudampfschifffahrtsgesellschaftskapitaensmuetze";
  for (const [width, height] of [[400, 800], [320, 800]] as const) {
    await page.setViewportSize({ width, height });
    await page.goto("/module/money");
    await workLocally(page);
    await allowances(page, ["Eating out", "Coffee", "Groceries", "Transport"], [long, "Fun", "Gifts"]);
    const card = page.locator("main [data-spend-renew]");
    await expect(card.locator("[data-renew]")).toHaveCount(3);

    // The four running rows and the whole pad are on screen, the pad still right above the dock.
    const pad = page.locator("[data-pad]");
    await expect(pad).toBeInViewport({ ratio: 1 });
    const dock = (await page.locator("[data-module-tabs]").boundingBox())!;
    const padBox = (await pad.boundingBox())!;
    expect(dock.y - (padBox.y + padBox.height)).toBeLessThan(24);
    expect(dock.y - (padBox.y + padBox.height)).toBeGreaterThanOrEqual(-1);

    for (const button of await card.getByRole("button").all()) expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    // Nothing is wider than its box, so nothing scrolls sideways.
    for (const box of [page.locator("html"), page.locator("main"), page.locator("main section").first(), card]) {
      expect(await box.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
    }
  }

  await page.locator("main").getByRole("button", { name: "Renew Fun" }).click();
  await expect(page.locator("main [data-spend-allowance]").filter({ hasText: "Fun" }).locator("> button")).toBeFocused();
});

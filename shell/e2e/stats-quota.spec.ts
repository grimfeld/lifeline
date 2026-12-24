import { expect, type Page } from "@playwright/test";
import { test } from "./support/test";
import { inCore } from "./support/core";

/**
 * A Daily quota (ADR 0139): an Additive Stat made with one, quick-logged up to
 * it from its tile, says so and reads as met there and on its page, with its
 * Streak and the Quota's line on the daily chart. The rules (met, over, decimals, the Streak) are unit tests of
 * `apps/stats/src/domain/aggregate.ts`.
 */

async function workLocally(page: Page) {
  const local = page.getByRole("button", { name: "Work locally" });
  await local.waitFor({ timeout: 3000 }).then(() => local.click(), () => {});
}

test("Stats: a Stat made with a Daily quota and logged up to it reads as met", async ({ page }) => {
  const name = `Push-ups ${Date.now()}`;
  await page.goto("/app/stats");
  await workLocally(page);
  await page.getByRole("button", { name: "New stat" }).click();
  const editor = page.getByRole("dialog");
  await editor.getByLabel("Name").fill(name);
  await editor.getByLabel("Unit").fill("push-ups");
  await editor.getByLabel("Quick-add amount").fill("60");
  await editor.getByLabel("Daily quota").fill("100");
  await editor.getByRole("button", { name: "Create" }).click();
  await expect(editor).toBeHidden();

  // Quick-logged up to it from its tile: today against the quota, then said to be met.
  const quickLog = page.getByRole("button", { name: `Log ${name}` });
  await expect(page.getByText("0 / 100", { exact: true })).toBeVisible();
  await quickLog.click();
  await expect(page.getByText("60 / 100", { exact: true })).toBeVisible();
  await quickLog.click();
  await expect(page.getByText(`${name}: daily quota met, 120 / 100`)).toBeVisible();
  await expect(page.getByText("120 / 100", { exact: true })).toBeVisible();

  const id = await inCore(page, async (core, title: string) => (await core.documentsOf("stat")).find((s: { title: string }) => s.title === title)?.id as string, name);
  await page.goto(`/app/stats/${id}`);
  await workLocally(page);
  await expect(page.getByText("120 / 100", { exact: true })).toBeVisible();
  await expect(page.getByText("Daily quota met")).toBeVisible();
  await expect(page.getByText("day streak · best 1")).toBeVisible();
  // The daily chart draws the Quota as a line.
  await expect(page.getByText("Daily quota 100")).toBeVisible();
});

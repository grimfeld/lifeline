import { expect, type Locator, type Page } from "@playwright/test";
import { test } from "./support/test";
import { workLocally } from "./support/journal";

/**
 * Money's looks (spec #953, ADR 0143): chosen in Money's Settings, saved in
 * the Workspace, so it holds after a reload; Money's pages and the Apps' pages
 * in Money wear it, the Hub keeps Lifeline's, and its fonts are fetched only
 * then. The choices and a failed save are `MoneySettings.test.tsx`'s, each
 * look's contrast `moneyLooks.test.ts`'s.
 */

/** The theme an element wears (its nearest `data-theme`). */
const wears = (el: Locator) => el.evaluate((node) => node.closest("[data-theme]")?.getAttribute("data-theme") ?? null);

/** Whether Pro's amounts' face is known to the page: it is added only once the look is worn. */
const hasProFont = (page: Page) => page.evaluate(() => [...document.fonts].some((f) => f.family.includes("IBM Plex Mono")));

test("Pro, chosen in Money's Settings, holds after a reload and dresses Money, not the Hub", async ({ page }) => {
  await page.goto("/module/money/settings");
  await workLocally(page);
  const lifeline = page.getByRole("radio", { name: "Lifeline's theme", exact: true });
  const pro = page.getByRole("radio", { name: "Pro", exact: true });
  await expect(lifeline).toBeChecked();
  expect(await wears(lifeline)).toBe("lifeline");
  expect(await hasProFont(page)).toBe(false);

  await pro.click();
  await expect(pro).toBeChecked();
  await expect.poll(() => wears(pro)).toBe("money-pro");
  await expect.poll(() => hasProFont(page)).toBe(true);
  expect(await wears(page.getByRole("navigation", { name: "Hub" }))).not.toBe("money-pro");

  await page.reload();
  await workLocally(page);
  await expect(page.getByRole("radio", { name: "Pro", exact: true })).toBeChecked();

  // An App's page in Money, the Budget under Targets' name, wears it too.
  await page.goto("/app/ledger/budget");
  await workLocally(page);
  const title = page.getByRole("region", { name: "Money", exact: true }).getByRole("heading", { level: 1 });
  await expect.poll(() => wears(title)).toBe("money-pro");
  expect(await title.evaluate((el) => getComputedStyle(el).fontFamily)).toContain("IBM Plex Serif");
});

test("Play, chosen in Money's Settings, holds after a reload, its text's face fetched only then", async ({ page }) => {
  /** Whether Play's text face is known to the page (its amounts' face is Culture's too). */
  const hasPlayFont = () => page.evaluate(() => [...document.fonts].some((f) => f.family.includes("Figtree")));
  await page.goto("/module/money/settings");
  await workLocally(page);
  const play = page.getByRole("radio", { name: "Play", exact: true });
  await expect(page.getByRole("radio", { name: "Lifeline's theme", exact: true })).toBeChecked();
  expect(await hasPlayFont()).toBe(false);

  await play.click();
  await expect(play).toBeChecked();
  await expect.poll(() => wears(play)).toBe("money-play");
  await expect.poll(hasPlayFont).toBe(true);

  await page.reload();
  await workLocally(page);
  await expect(page.getByRole("radio", { name: "Play", exact: true })).toBeChecked();
  await expect.poll(() => wears(page.getByRole("radio", { name: "Play", exact: true }))).toBe("money-play");
});

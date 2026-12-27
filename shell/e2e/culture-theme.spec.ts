import { expect, type Locator, type Page } from "@playwright/test";
import { test } from "./support/test";
import { inCore } from "./support/core";

/**
 * Culture's theme (#849, ADR 0143): chosen in Culture's Settings, saved in the
 * Workspace, so it holds after a reload; a Peek opened from one of Now's Cards
 * wears it, and so do Culture's places on the desk and in the Phone dock. The
 * choice, its save and the theme's contrast are unit tests
 * (`shell/src/modules/culture/`).
 */

async function workLocally(page: Page) {
  const local = page.getByRole("button", { name: "Work locally" });
  await local.waitFor({ timeout: 3000 }).then(() => local.click(), () => {});
}

/** The theme an element wears (its nearest `data-theme`) and the page colour it draws with there. */
const wears = (el: Locator) =>
  el.evaluate((node) => {
    const area = node.closest("[data-theme]");
    return { theme: area?.getAttribute("data-theme") ?? null, background: area ? getComputedStyle(area).getPropertyValue("--background").trim() : "" };
  });

const CULTURE = { theme: "culture", background: "#121316" };

/** Whether Culture's own text font is known to the page: it is added only once the theme is worn. */
const hasCultureFont = (page: Page) => page.evaluate(() => [...document.fonts].some((f) => f.family.includes("Instrument Sans")));

test("Culture's theme, chosen in its Settings, holds after a reload and dresses a Peek opened from a Now Card", async ({ page }) => {
  await page.goto("/module/culture/settings");
  await workLocally(page);
  const lifeline = page.getByRole("radio", { name: "Lifeline's theme", exact: true });
  const culture = page.getByRole("radio", { name: "Culture's theme", exact: true });
  await expect(lifeline).toBeChecked();
  expect((await wears(lifeline)).theme).toBe("lifeline");
  expect(await hasCultureFont(page)).toBe(false);

  await culture.click();
  await expect(culture).toBeChecked();
  await expect.poll(() => wears(culture)).toEqual(CULTURE);
  await expect.poll(() => hasCultureFont(page)).toBe(true);

  await page.reload();
  await workLocally(page);
  await expect(page.getByRole("radio", { name: "Culture's theme", exact: true })).toBeChecked();

  // A film waiting, in Now's To watch Card: its Peek carries the theme.
  await expect.poll(() => inCore(page, async (core) => !!core.documentType("movie"), null)).toBe(true);
  const title = `Stalker ${Date.now()}`;
  await inCore(
    page,
    async (core, t: string) => core.putDocument({ type: "movie", title: t, body: "", engagement: "UNSTARTED", acquisition: "WANTED", addedOn: "2099-01-01" }),
    title,
  );
  await page.getByRole("link", { name: "Now", exact: true }).click();
  // The row's button, named by its title first; its Start button names it after the verb.
  await page.getByRole("button", { name: new RegExp(`^${title}`) }).click();
  const peek = page.getByRole("dialog", { name: title });
  await expect(peek).toBeVisible();
  expect(await wears(peek)).toEqual(CULTURE);
});

test("Culture's places, Settings last, wear its theme on the desk and in the Phone dock", { tag: "@also-phone" }, async ({ page }) => {
  await page.goto("/module/culture");
  await workLocally(page);
  await inCore(page, async (core) => core.saveModuleTheme("culture", "culture"), null);

  // The places as this width shows them: the sidebar on the desk, the Phone dock's row on a phone.
  const settings = page.locator("a[href='/module/culture/settings']").filter({ visible: true });
  await expect(settings).toHaveText("Settings");
  await expect(settings.locator("xpath=preceding-sibling::a")).toHaveCount(6);
  await expect(settings.locator("xpath=following-sibling::a")).toHaveCount(0);
  // The link and the row behind it, which on a phone is the dock's.
  await expect.poll(() => wears(settings)).toEqual(CULTURE);
  await expect.poll(() => wears(settings.locator("xpath=.."))).toEqual(CULTURE);
  await settings.click();
  await expect(page.getByRole("radio", { name: "Culture's theme", exact: true })).toBeChecked();
});

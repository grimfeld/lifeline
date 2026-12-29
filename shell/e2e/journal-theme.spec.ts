import { expect, type Locator, type Page } from "@playwright/test";
import { test } from "./support/test";
import { inCore } from "./support/core";

/**
 * The Journal's theme (#885, ADR 0143): chosen in the Journal's Settings, saved
 * in the Workspace, so it holds after a reload; a Peek opened from a Journal
 * page wears it, and so do the Journal's places on the desk and in the Phone
 * dock, while the Hub keeps Lifeline's. The choice, its save and the theme's
 * contrast are unit tests (`shell/src/modules/journal/`).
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

const JOURNAL = { theme: "journal", background: "#181c20" };

/** Whether the Journal's reading font is known to the page: it is added only once the theme is worn. */
const hasJournalFont = (page: Page) => page.evaluate(() => [...document.fonts].some((f) => f.family.includes("Literata")));

test("the Journal's theme, chosen in its Settings, holds after a reload and dresses a Peek, not the Hub", async ({ page }) => {
  await page.goto("/module/journal/settings");
  await workLocally(page);
  const lifeline = page.getByRole("radio", { name: "Lifeline's theme", exact: true });
  const journal = page.getByRole("radio", { name: "Journal's theme", exact: true });
  await expect(lifeline).toBeChecked();
  expect((await wears(lifeline)).theme).toBe("lifeline");
  expect(await hasJournalFont(page)).toBe(false);

  await journal.click();
  await expect(journal).toBeChecked();
  await expect.poll(() => wears(journal)).toEqual(JOURNAL);
  await expect.poll(() => hasJournalFont(page)).toBe(true);
  // The Hub, around the Journal's Window, keeps Lifeline's.
  expect((await wears(page.getByRole("navigation", { name: "Hub" }))).theme).not.toBe("journal");

  await page.reload();
  await workLocally(page);
  await expect(page.getByRole("radio", { name: "Journal's theme", exact: true })).toBeChecked();

  // A Day linking another page: the link's Peek (Ctrl+Enter, the caret in it) carries the theme.
  const title = `Lake ${Date.now()}`;
  await inCore(
    page,
    async (core, t: string) => {
      await core.putDocument({ type: "daily", title: "2001-02-18", body: `Walked to [[${t}]].` });
      await core.putDocument({ type: "note", title: t, body: "Still water." });
    },
    title,
  );
  await page.goto("/app/journal?d=2001-02-18");
  await workLocally(page);
  await page.locator(".cm-content").getByText(title).click();
  await page.keyboard.press("Control+Enter");
  const peek = page.getByRole("dialog", { name: title });
  await expect(peek).toBeVisible();
  expect(await wears(peek)).toEqual(JOURNAL);
});

test("the Journal's places wear its theme on the desk and in the Phone dock", { tag: "@also-phone" }, async ({ page }) => {
  await page.goto("/module/journal/settings");
  await workLocally(page);
  await inCore(page, async (core) => core.saveModuleTheme("journal", "journal"), null);

  // The places as this width shows them: the sidebar on the desk, the Phone dock's row on a phone.
  const settings = page.locator("a[href='/module/journal/settings']").filter({ visible: true });
  await expect(settings).toHaveText("Settings");
  await expect.poll(() => wears(settings)).toEqual(JOURNAL);
  await expect.poll(() => wears(settings.locator("xpath=.."))).toEqual(JOURNAL);
});

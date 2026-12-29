import { expect, type Page } from "@playwright/test";
import { test } from "./support/test";
import { workLocally } from "./support/journal";

/**
 * The Journal's Settings (spec #903): the last of its places, where the Journal
 * opens and the entries that were only Commands. Where each choice leads, and
 * that a failed save changes nothing, are `journalOpening.test.ts`'s and
 * `JournalSettings.test.tsx`'s.
 */

/** A place in the Journal's list: the sidebar on the desk, the Phone dock's tabs on a phone (one is shown at each width). */
const place = (page: Page, title: string) =>
  page.getByRole("link", { name: title, exact: true }).and(page.locator('a[href^="/app/journal"], a[href^="/module/journal"]'));

test("moving to Settings and back: opening the Journal on the month, while Open today keeps today", { tag: "@also-phone" }, async ({ page }) => {
  await page.goto("/module/journal");
  await workLocally(page);
  await expect(page).toHaveURL(/\/app\/journal$/);

  await place(page, "Settings").click();
  await expect(page).toHaveURL(/\/module\/journal\/settings$/);
  await expect(page.getByRole("heading", { name: "Settings", level: 1 })).toBeVisible();
  await expect(place(page, "Settings")).toHaveAttribute("aria-current", "page");
  // Last in a row wider than the phone: the row scrolls to it.
  await expect(place(page, "Settings")).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole("heading", { level: 2 })).toHaveText(["Theme", "Open the Journal at", "Types and Templates", "Private folder", "Unused attachments"]);
  // The seed holds a locked Private folder.
  for (const name of ["Document types & templates…", "Unlock private notes…", "Clean up unused attachments…"]) await expect(page.getByRole("button", { name })).toBeVisible();

  const opens = page.getByRole("group", { name: "Open the Journal at" });
  await expect(opens.getByRole("radio", { name: "Today's Day" })).toBeChecked();
  await opens.getByRole("radio", { name: "The month" }).check();

  // Opening the Journal from the Hub now shows this month's review…
  await page.goto("/module/journal");
  await workLocally(page);
  // `p/month` leads on to the month's own key (`p/2026-12`) by a replace: wait for it, as
  // Write clicked before it lands is overtaken by it.
  await expect(page).toHaveURL(/\/app\/journal\/p\/\d{4}-\d{2}$/);
  // …and Write is still today's Day.
  await place(page, "Write").click();
  await expect(page).toHaveURL(/\/app\/journal$/);
});

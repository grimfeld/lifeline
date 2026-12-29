import { expect, type Page } from "@playwright/test";
import { test } from "./support/test";
import { seedJournal, titlesOf, workLocally } from "./support/journal";

/**
 * The Journal's places and its Reviews place (spec #901, ADR 0146): Write,
 * Reviews, Memories, Types, and a shelf of past reviews to start one from.
 * Templates is Types' second tab. Which stretches the shelf lists is
 * `reviews.test.ts`'s; the place list and where each old address leads are
 * `JournalModule.test.ts`'s.
 */

/**
 * A place in the Journal's list: the sidebar on the desk, the Phone dock's tabs on a phone (only one
 * is shown at each width). A place is an App screen, so its address is the Journal's, never a raw
 * data link's (the Memories Base is named "Memories" too).
 */
const place = (page: Page, title: string) => page.getByRole("link", { name: title, exact: true }).and(page.locator('a[href^="/app/journal"]'));

test("moving between the places: Write, Reviews, a review in it, Memories, Types", { tag: "@also-phone" }, async ({ page }) => {
  await page.goto("/app/journal");
  await workLocally(page);
  await expect(place(page, "Write")).toHaveAttribute("aria-current", "page");
  // Templates is a tab of Types now, not a place.
  await expect(place(page, "Types")).toBeVisible();
  await expect(place(page, "Templates")).toHaveCount(0);

  await place(page, "Reviews").click();
  await expect(page).toHaveURL(/\/app\/journal\/p$/);
  await expect(page.getByRole("heading", { name: "Reviews", level: 1 })).toBeVisible();
  await expect(place(page, "Reviews")).toHaveAttribute("aria-current", "page");

  // This week's review, opened from Reviews: Reviews is still the place.
  await page.getByRole("link", { name: /^This week/ }).click();
  await expect(page).toHaveURL(/\/app\/journal\/p\/\d{4}-W\d{2}$/);
  await expect(place(page, "Reviews")).toHaveAttribute("aria-current", "page");

  await place(page, "Memories").click();
  await expect(page).toHaveURL(/\/app\/journal\/memories$/);
  await place(page, "Types").click();
  await expect(page).toHaveURL(/\/app\/journal\/t$/);
  await place(page, "Write").click();
  await expect(page).toHaveURL(/\/app\/journal$/);
});

test("a past review is started from the shelf, and opening it makes nothing until Start the review", async ({ page }) => {
  const year = new Date().getFullYear();
  const [lastYear, before] = [String(year - 1), String(year - 2)];
  await seedJournal(page, { days: { [`${lastYear}-03-10`]: "Spring came early." }, reviews: { [before]: "## What mattered\nA good year." } });

  await page.goto("/app/journal/p");
  await workLocally(page);
  await page.getByRole("radio", { name: "Years" }).click();
  await expect(page).toHaveURL(/\?by=year$/);

  const shelf = page.getByRole("region", { name: "Past reviews" });
  const unwritten = shelf.getByRole("link", { name: new RegExp(`^${lastYear}`) });
  await expect(unwritten).toContainText("1 written Day to draw on");
  await expect(shelf.getByRole("link", { name: new RegExp(`^${before}`) })).toContainText("A good year.");

  await unwritten.click();
  await expect(page).toHaveURL(new RegExp(`/app/journal/p/${lastYear}$`));
  const start = page.getByRole("button", { name: "Start the review" });
  await expect(start).toBeVisible();
  expect(await titlesOf(page, "year")).not.toContain(lastYear);

  await start.click();
  await expect(start).toBeHidden();
  await expect.poll(() => titlesOf(page, "year")).toContain(lastYear);
});

test("Templates is Types' second tab, kept in the address, and the old Templates page opens it", async ({ page }) => {
  await page.goto("/app/journal/t");
  await workLocally(page);
  await expect(page.getByRole("tab", { name: "Types" })).toHaveAttribute("aria-selected", "true");

  await page.getByRole("tab", { name: "Templates" }).click();
  await expect(page).toHaveURL(/\/app\/journal\/t\?tab=templates$/);
  await expect(page.getByText("Each kind of page has its own.")).toBeVisible();
  await expect(place(page, "Types")).toHaveAttribute("aria-current", "page");

  await page.reload();
  await workLocally(page);
  await expect(page.getByRole("tab", { name: "Templates" })).toHaveAttribute("aria-selected", "true");

  // A link to one type's Templates, as the old Templates page had it, lands on that type's section.
  await page.goto("/app/journal/templates#templates-week");
  await workLocally(page);
  await expect(page).toHaveURL(/\/app\/journal\/t\?tab=templates#templates-week$/);
  await expect(page.locator("#templates-week")).toBeInViewport();
});

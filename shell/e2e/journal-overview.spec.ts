import { expect, type Locator, type Page } from "@playwright/test";
import { test } from "./support/test";
import { workLocally } from "./support/journal";

/**
 * The Journal's Overview (spec #903): a place after Types, the Journal's Cards
 * rearranged as on any Module's Overview. Which Cards it starts with, and that
 * an arrangement is kept, are `JournalModule.test.ts`'s.
 */

/** A place in the Journal's list: the sidebar on the desk, the Phone dock's tabs on a phone (one is shown at each width). */
const place = (page: Page, title: string) =>
  page.getByRole("link", { name: title, exact: true }).and(page.locator('a[href^="/app/journal"], a[href^="/module/journal"]'));

/** At least 44 px each way: what a thumb can reach (ADR 0064). */
async function expectThumbSized(control: Locator) {
  const box = await control.boundingBox();
  expect(Math.min(box!.width, box!.height), "the control's smaller side, in px").toBeGreaterThanOrEqual(44);
}

test("moving to Overview and back: its Cards, Edit, Add a card and Reset to default", { tag: "@also-phone" }, async ({ page, isMobile }) => {
  // The Module's own address still leads to the Journal.
  await page.goto("/module/journal");
  await workLocally(page);
  await expect(page).toHaveURL(/\/app\/journal$/);

  await place(page, "Overview").click();
  await expect(page).toHaveURL(/\/module\/journal\/overview$/);
  await expect(page.getByRole("heading", { name: "Overview", level: 1 })).toBeVisible();
  await expect(place(page, "Overview")).toHaveAttribute("aria-current", "page");
  await expect(page.getByText("Journal streak · 30d")).toBeVisible();
  if (isMobile) {
    // The row of tabs is wider than the phone: it scrolls to the place it is on, and each tab is a thumb's 44 px.
    await expect(place(page, "Overview")).toBeInViewport({ ratio: 1 });
    await expectThumbSized(place(page, "Overview"));
    await expectThumbSized(page.getByRole("button", { name: "Edit" }));
  }

  // Rearranged as any Overview: a Card removed, then Reset to default brings the ten back.
  await page.getByRole("button", { name: "Edit" }).click();
  const remove = page.getByRole("button", { name: "Remove card" });
  await expect(remove).toHaveCount(10);
  if (isMobile) {
    for (const name of ["Move card down", "Make card taller", "Configure card", "Remove card"]) await expectThumbSized(page.getByRole("button", { name }).first());
  }
  await remove.first().click();
  await expect(remove).toHaveCount(9);

  // Add a card offers the Cards that need a setting first.
  await page.getByRole("button", { name: "Add card" }).click();
  const picker = page.getByRole("dialog", { name: "Add a card" });
  for (const title of ["Mentions of…", "Pinned note", "Saved search"]) await expect(picker.getByRole("button", { name: title })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(picker).toBeHidden();

  await page.getByRole("button", { name: "Done" }).click();
  await page.getByRole("button", { name: "Overview actions" }).click();
  await page.getByRole("menuitem", { name: "Reset to default" }).click();
  await page.getByRole("button", { name: "Edit" }).click();
  await expect(remove).toHaveCount(10);
  await page.getByRole("button", { name: "Done" }).click();

  await place(page, "Write").click();
  await expect(page).toHaveURL(/\/app\/journal$/);
});

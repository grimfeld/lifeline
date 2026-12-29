import { expect, type Page } from "@playwright/test";
import { test } from "./support/test";
import { calendar, calendarTile, openDay, seedJournal, workLocally } from "./support/journal";

/**
 * The Journal's distances (spec #904, ADR 0146): Page and Days keep the open
 * Day, and the distance is in the address. The seeding and finding helpers
 * are in `support/journal.ts`; the rules (reading the address, the rows of
 * Days) are unit tests beside the code.
 */

/** The address the page is at, as `/app/journal?…`. */
const at = (page: Page, address: string) => expect(page).toHaveURL((u) => u.pathname + u.search === address);

test.describe("Journal distances · Page and Days (#918)", () => {
  test("zooming out to Days and back keeps the open Day, a Day opens in place, and Back returns to each distance", async ({ page }) => {
    await seedJournal(page, { days: { "2001-02-13": "Lunch by the river.", "2001-02-14": "Valentine's, read through.", "2001-02-20": "Rain on the roof." } });
    await openDay(page, "2001-02-14");
    const distance = page.getByRole("radiogroup", { name: "Distance" });

    // Out to Days: the same Day, open in full, the others under and over it.
    await distance.getByRole("radio", { name: "Days" }).click();
    await at(page, "/app/journal?d=2001-02-14&z=days");
    const days = page.getByRole("list", { name: "Days" });
    await expect(days.locator("[aria-current='date']")).toContainText("Valentine's, read through.");
    await expect(days.getByRole("button", { name: /Lunch by the river\./ })).toBeVisible();

    // Another Day opens in place, at Days; Back returns to the one before.
    await days.getByRole("button", { name: /Rain on the roof\./ }).click();
    await at(page, "/app/journal?d=2001-02-20&z=days");
    await expect(days.locator("[aria-current='date']")).toContainText("Rain on the roof.");
    await page.goBack();
    await at(page, "/app/journal?d=2001-02-14&z=days");
    await expect(days.locator("[aria-current='date']")).toContainText("Valentine's, read through.");

    // Back in to Page on the same Day, then Back to Days.
    await days.getByRole("button", { name: "Open page" }).click();
    await at(page, "/app/journal?d=2001-02-14");
    await expect(page.getByText("Valentine's, read through.")).toBeVisible();
    await expect(distance.getByRole("radio", { name: "Page" })).toHaveAttribute("aria-checked", "true");
    await page.goBack();
    await at(page, "/app/journal?d=2001-02-14&z=days");
    await expect(days.locator("[aria-current='date']")).toContainText("Valentine's, read through.");
  });
});

test.describe("Journal distances · beside Days and its keys (#920)", () => {
  const days = { "2001-02-13": "Lunch by the river.", "2001-02-14": "Valentine's, read through.", "2001-02-20": "Rain on the roof." };

  test("Days has the streak and a year's words beside it, and Alt+arrows move the open Day", async ({ page }) => {
    await seedJournal(page, { days });
    await openDay(page, "2001-02-14");
    const writing = page.getByRole("complementary", { name: "Writing" });
    await expect(writing).toBeHidden();
    await page.getByRole("radiogroup", { name: "Distance" }).getByRole("radio", { name: "Days" }).click();
    await expect(writing).toContainText("Streak");
    await expect(writing).toContainText("Words, last 12 months");

    // A day at a time, written or not; with Shift, the nearest written Day. Each
    // key waits for the Day to be on screen, which draws after the address moves.
    const open = page.getByRole("list", { name: "Days" }).locator("[aria-current='date']");
    const press = async (keys: string, date: string) => {
      await page.keyboard.press(keys);
      await expect(open).toHaveAttribute("data-date", date);
      await at(page, `/app/journal?d=${date}&z=days`);
    };
    await press("Alt+ArrowRight", "2001-02-15");
    await press("Alt+Shift+ArrowRight", "2001-02-20");
    await press("Alt+Shift+ArrowLeft", "2001-02-14");
    await press("Alt+ArrowLeft", "2001-02-13");

    // A day picked in the margin's calendar opens at Days too, as the other date controls do.
    await calendarTile(calendar(page), "2001-02-20").click();
    await expect(open).toHaveAttribute("data-date", "2001-02-20");
    await at(page, "/app/journal?d=2001-02-20&z=days");
  });

  test("on a phone the streak and a year's words are in the margin's Calendar tab, not beside Days", { tag: "@phone" }, async ({ page }) => {
    await seedJournal(page, { days });
    await openDay(page, "2001-02-14");
    const distance = page.getByRole("combobox", { name: "Distance" });
    // 44 px high to touch, in a dock line no taller for it: over an open keyboard the text needs that height.
    expect((await distance.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    expect((await page.locator("[data-phone-dock-line]").boundingBox())!.height).toBeLessThan(44);
    await distance.click();
    await page.getByRole("option", { name: "Days" }).click();
    await at(page, "/app/journal?d=2001-02-14&z=days");
    await expect(page.getByRole("list", { name: "Days" })).toBeVisible();
    await expect(page.getByText("Words, last 12 months")).toBeHidden();
    // The open Day's date and Open page, which go to Page, are 44 px high to touch.
    const date = page.getByRole("list", { name: "Days" }).locator("[aria-current='date'] > button").first();
    expect((await date.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    expect((await page.getByRole("button", { name: "Open page" }).boundingBox())!.height).toBeGreaterThanOrEqual(44);

    await page.getByRole("button", { name: /^Margin/ }).click();
    const sheet = page.getByRole("dialog", { name: "Margin" });
    await sheet.getByRole("combobox", { name: "Part of the margin" }).click();
    await page.getByRole("option", { name: "Calendar" }).click();
    await expect(sheet.getByText("Streak")).toBeVisible();
    await expect(sheet.getByText("Words, last 12 months")).toBeVisible();
  });
});

test.describe("Journal distances · quiet days and week lines (#919)", () => {
  test("a folded line opens to its quiet days, and a week's line leads to its review", async ({ page }) => {
    await seedJournal(page, {
      days: { "2001-02-13": "Lunch by the river.", "2001-02-18": "Rain on the roof." },
      reviews: { "2001-W07": "A slow, good week." },
    });
    await page.goto("/app/journal?d=2001-02-18&z=days");
    await workLocally(page);
    const days = page.getByRole("list", { name: "Days" });

    const quiet = days.getByRole("button", { name: "4 quiet days", exact: true });
    await quiet.click();
    await expect(quiet).toHaveAttribute("aria-expanded", "true");
    await expect(days.getByRole("button", { name: /Nothing written\./ })).toHaveCount(4);

    await days.getByRole("link", { name: /A slow, good week\./ }).click();
    await at(page, "/app/journal/p/2001-W07");
  });

  test("the longest opening words stay inside their week's line", { tag: "@phone" }, async ({ page }) => {
    const long = `${"unbroken".repeat(60)} ${"and many more words ".repeat(60)}`;
    await seedJournal(page, { days: { "2001-02-13": long, "2001-02-18": long }, reviews: { "2001-W07": long } });
    await page.goto("/app/journal?d=2001-02-18&z=days");
    await workLocally(page);
    const line = page.getByRole("list", { name: "Days" }).getByRole("link", { name: /unbroken/ });
    await expect(line).toBeVisible();
    // Neither the line nor anything around it scrolls sideways.
    await expect.poll(() => line.evaluate((el) => {
      for (let e: Element | null = el; e; e = e.parentElement) if (e.scrollWidth > e.clientWidth + 1) return e.tagName;
      return "";
    })).toBe("");
  });
});

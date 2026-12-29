import { expect, type Locator, type Page } from "@playwright/test";
import { test } from "./support/test";
import { calendar, calendarTile, openDay, seedJournal, titlesOf, workLocally } from "./support/journal";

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

test.describe("Journal distances · Month (#922)", () => {
  const days = { "2001-02-13": "Lunch by the river.", "2001-02-14": "Valentine's, read through.", "2001-03-02": "Rain on the roof." };

  test("zooming out to Month shows the open Day's month, a day is picked beside it, and picking it again opens its page", async ({ page }) => {
    await seedJournal(page, { days });
    await openDay(page, "2001-02-14");
    await page.getByRole("radiogroup", { name: "Distance" }).getByRole("radio", { name: "Month" }).click();
    await at(page, "/app/journal?d=2001-02-14&z=month");
    const picked = page.getByRole("region", { name: "Picked Day" });
    await expect(picked).toContainText("Valentine's, read through.");

    // With the margin shown, the picked Day is in sight: beside the weeks, or straight under them, before the reviews.
    const month = page.getByRole("region", { name: /February 2001/ });
    await expect(page.getByRole("complementary", { name: "Journal" })).toBeVisible();
    await expect(picked).toBeInViewport();
    const weeks = (await month.boundingBox())!;
    const day = (await picked.boundingBox())!;
    const reviews = (await page.getByRole("navigation", { name: /^Reviews of / }).boundingBox())!;
    expect(day.x >= weeks.x + weeks.width || (day.y >= weeks.y + weeks.height && day.y < reviews.y)).toBe(true);

    // Another day is picked in place; Back returns to the one before.
    await month.getByRole("button", { name: /13 Feb 2001, written/ }).click();
    await at(page, "/app/journal?d=2001-02-13&z=month");
    await expect(picked).toContainText("Lunch by the river.");
    await page.goBack();
    await at(page, "/app/journal?d=2001-02-14&z=month");

    // Next and Alt+← move by a month, keeping the distance. The toolbar's names the month it goes to, apart from the margin calendar's Next month.
    await page.getByRole("button", { name: "Next month, March 2001", exact: true }).click();
    await at(page, "/app/journal?d=2001-03-14&z=month");
    // The key waits for March to be on screen, which draws after the address moves.
    await expect(page.getByRole("region", { name: /March 2001/ })).toBeVisible();
    await page.keyboard.press("Alt+ArrowLeft");
    await at(page, "/app/journal?d=2001-02-14&z=month");

    // Picking the open day again goes to Page, on it. The second pick waits for
    // the first to be on screen, which draws after the address moves: until then
    // the day isn't the picked one, and picking it picks it again.
    const thirteenth = month.getByRole("button", { name: /13 Feb 2001, written/ });
    await thirteenth.click();
    await at(page, "/app/journal?d=2001-02-13&z=month");
    await expect(thirteenth).toHaveAttribute("aria-pressed", "true");
    await thirteenth.click();
    await at(page, "/app/journal?d=2001-02-13");
    await expect(page.getByRole("radiogroup", { name: "Distance" }).getByRole("radio", { name: "Page" })).toHaveAttribute("aria-checked", "true");
    await expect(page.getByRole("textbox").filter({ hasText: "Lunch by the river." })).toBeVisible();
  });

  test("picking today at Month makes no Day; opening its page does", async ({ page }) => {
    await seedJournal(page, { days });
    await page.clock.setFixedTime(new Date("2001-02-20T12:00:00"));
    await page.goto("/app/journal?z=month");
    await workLocally(page);
    const today = page.getByRole("region", { name: /February 2001/ }).getByRole("button", { name: /20 Feb/ });
    await expect(today).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("radiogroup", { name: "Distance" }).getByRole("radio", { name: "Days" }).click();
    await expect(page.getByRole("list", { name: "Days" }).locator("[aria-current='date']")).toContainText("Nothing written.");
    expect(await titlesOf(page, "daily")).not.toContain("2001-02-20");
    await page.getByRole("button", { name: "Open page" }).click();
    await expect.poll(() => titlesOf(page, "daily")).toContain("2001-02-20");
  });

  test("on a phone each day and Open page are 44 px to touch, and the month stays inside the screen", { tag: "@phone" }, async ({ page }) => {
    await seedJournal(page, { days });
    await page.goto("/app/journal?d=2001-02-14&z=month");
    await workLocally(page);
    const month = page.getByRole("region", { name: /February 2001/ });
    const day = month.getByRole("button", { name: /14 Feb 2001, written/ });
    await expect(day).toBeVisible();
    const box = (await day.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.width).toBeGreaterThanOrEqual(44);
    // The days touch here: the picked one is drawn over the next, which would hide the right of its ring.
    await expect(day).toHaveCSS("z-index", "1");
    expect((await page.getByRole("button", { name: "Open page" }).boundingBox())!.height).toBeGreaterThanOrEqual(44);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.getByRole("button", { name: "Open page" }).click();
    await at(page, "/app/journal?d=2001-02-14");
  });
});

test.describe("Journal distances · Month's reviews and writing (#923)", () => {
  const days = { "2001-02-13": "Lunch by the river." };
  const reviews = { "2001-W07": "A slow, good week.", "2001-02": "February went by." };

  test("a week's dot and the month's review open their pages, and the streak and words are beside", async ({ page }) => {
    await seedJournal(page, { days, reviews });
    await page.goto("/app/journal?d=2001-02-14&z=month");
    await workLocally(page);
    await expect(page.getByRole("complementary", { name: "Writing" })).toContainText("Words, last 12 months");
    await expect(page.getByRole("link", { name: "Week 6, 2001 review, not written" })).toBeVisible();
    await page.getByRole("link", { name: "Week 7, 2001 review, written" }).click();
    await at(page, "/app/journal/p/2001-W07");
    await page.goBack();
    await page.getByRole("navigation", { name: "Reviews of February 2001" }).getByRole("link", { name: /February went by\./ }).click();
    await at(page, "/app/journal/p/2001-02");
  });

  test("on a phone the dots and reviews are 44 px to touch, and the streak and words are in the margin's Calendar tab", { tag: "@phone" }, async ({ page }) => {
    await seedJournal(page, { days, reviews });
    await page.goto("/app/journal?d=2001-02-14&z=month");
    await workLocally(page);
    for (const target of [page.getByRole("link", { name: "Week 7, 2001 review, written" }), page.getByRole("navigation", { name: "Reviews of February 2001" }).getByRole("link").first()]) {
      await expect(target).toBeVisible();
      const box = (await target.boundingBox())!;
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.width).toBeGreaterThanOrEqual(44);
    }
    await expect(page.getByText("Words, last 12 months")).toBeHidden();
    await page.getByRole("button", { name: /^Margin/ }).click();
    const sheet = page.getByRole("dialog", { name: "Margin" });
    // The margin's parts are a select or tabs in view (#938): this case holds with either.
    const select = sheet.getByRole("combobox", { name: "Part of the margin" });
    const tab = sheet.getByRole("tab", { name: "Calendar" });
    await expect(select.or(tab)).toBeVisible();
    if (await select.isVisible()) await select.click();
    await tab.or(page.getByRole("option", { name: "Calendar" })).click();
    await expect(sheet.getByText("Words, last 12 months")).toBeVisible();
  });
});

test.describe("Journal distances · Year (#924)", () => {
  const days = { "2000-05-01": "Long ago.", "2001-02-13": "Lunch by the river.", "2001-03-02": "Rain on the roof." };

  test("zooming out to Year shows its months, a year's bar jumps to it, and a month opens at Month", async ({ page }) => {
    await seedJournal(page, { days });
    await openDay(page, "2001-02-14");
    await page.getByRole("radiogroup", { name: "Distance" }).getByRole("radio", { name: "Year" }).click();
    await at(page, "/app/journal?d=2001-02-14&z=year");
    const year = page.getByRole("region", { name: "2001" });
    await expect(year.getByRole("button", { name: /^February 2001, 1 Day written$/ })).toBeVisible();

    // A year's bar jumps to it; Back returns to the year before. Each waits for its year to be on screen.
    await page.getByRole("navigation", { name: "Years" }).getByRole("button", { name: "2000, 1 Day written" }).click();
    await at(page, "/app/journal?d=2000-02-14&z=year");
    await expect(page.getByRole("region", { name: "2000" })).toBeVisible();
    await page.keyboard.press("Alt+ArrowRight");
    await at(page, "/app/journal?d=2001-02-14&z=year");
    await expect(year).toBeVisible();

    // Previous is named by the year it goes to, and goes there.
    await page.getByRole("button", { name: "Previous year, 2000", exact: true }).click();
    await at(page, "/app/journal?d=2000-02-14&z=year");
    await expect(page.getByRole("region", { name: "2000" })).toBeVisible();
    await page.getByRole("button", { name: "Next year, 2001", exact: true }).click();
    await at(page, "/app/journal?d=2001-02-14&z=year");
    await expect(year).toBeVisible();

    // A month opens at Month, on the open Day's day of it.
    await year.getByRole("button", { name: /^March 2001, 1 Day written$/ }).click();
    await at(page, "/app/journal?d=2001-03-14&z=month");
    await expect(page.getByRole("region", { name: /March 2001/ })).toBeVisible();
    await page.goBack();
    await at(page, "/app/journal?d=2001-02-14&z=year");
  });

  test("on a phone the shade switch sits in the Phone dock, each month, year and the switch are 44 px to touch, and Year stays inside the screen", { tag: "@phone" }, async ({ page }) => {
    await seedJournal(page, { days });
    await page.goto("/app/journal?d=2001-02-14&z=year");
    await workLocally(page);
    // The switch beside Distance in the dock, not in Year's scrolling content.
    const dock = page.locator("[data-phone-dock-line]");
    const shadeBy = dock.getByRole("combobox", { name: "Shade by" });
    await expect(shadeBy).toBeVisible();
    await expect(page.getByRole("combobox", { name: "Shade by" })).toHaveCount(1);
    // The dock keeps its controls inside the screen.
    expect(await dock.evaluate((el) => el.scrollWidth <= el.clientWidth && el.getBoundingClientRect().right <= window.innerWidth)).toBe(true);
    const targets = [
      page.getByRole("region", { name: "2001" }).getByRole("button", { name: /^February 2001/ }),
      page.getByRole("navigation", { name: "Years" }).getByRole("button", { name: /^2001,/ }),
      shadeBy,
    ];
    for (const target of targets) {
      await expect(target).toBeVisible();
      const box = (await target.boundingBox())!;
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.width).toBeGreaterThanOrEqual(44);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });

  test("on a phone the open year's bar keeps its whole ring when the years outgrow the width", { tag: "@phone" }, async ({ page }) => {
    await seedJournal(page, { days: { "1990-05-01": "Long ago.", ...days } });
    await page.goto("/app/journal?d=2001-02-14&z=year");
    await workLocally(page);
    const years = page.getByRole("navigation", { name: "Years" });
    const open = years.getByRole("button", { name: /^2001,/ });
    await expect(open).toBeInViewport();
    // Its ring is drawn just outside it, so it stops short of the row's edges, which cut what passes them.
    const [row, bar] = [(await years.boundingBox())!, (await open.boundingBox())!];
    expect(bar.x - row.x).toBeGreaterThanOrEqual(3);
    expect(row.x + row.width - (bar.x + bar.width)).toBeGreaterThanOrEqual(3);
  });
});

test.describe("Journal distances · swiping between days (#925)", () => {
  test("on a phone a swipe on Page goes to the day before, one in the text does not, and one at Month does nothing", { tag: "@phone" }, async ({ page }) => {
    await seedJournal(page, { days: { "2001-02-14": "Valentine's, read through." } });
    await page.goto("/app/journal?d=2001-02-14");
    await workLocally(page);
    const text = page.getByRole("textbox").filter({ hasText: "Valentine's, read through." });
    await expect(text).toBeVisible();

    // A finger moving right, quickly: down on `target`, up 120 px further on.
    const swipeRight = (target: Locator) =>
      target.evaluate((el) => {
        const touch = (x: number) => new Touch({ identifier: 1, target: el, clientX: x, clientY: 300 });
        el.dispatchEvent(new TouchEvent("touchstart", { bubbles: true, touches: [touch(100)], changedTouches: [touch(100)] }));
        el.dispatchEvent(new TouchEvent("touchend", { bubbles: true, touches: [], changedTouches: [touch(220)] }));
      });

    await swipeRight(text);
    await at(page, "/app/journal?d=2001-02-14");
    await swipeRight(page.getByRole("group", { name: "The day", exact: true }));
    await at(page, "/app/journal?d=2001-02-13");

    // Two swipes at once, before the first one's page is drawn, go two days back.
    await expect(page.getByText("Nothing written on")).toBeVisible();
    await page.getByRole("group", { name: "The day", exact: true }).evaluate((el) => {
      const touch = (x: number) => new Touch({ identifier: 1, target: el, clientX: x, clientY: 300 });
      for (let i = 0; i < 2; i++) {
        el.dispatchEvent(new TouchEvent("touchstart", { bubbles: true, touches: [touch(100)], changedTouches: [touch(100)] }));
        el.dispatchEvent(new TouchEvent("touchend", { bubbles: true, touches: [], changedTouches: [touch(220)] }));
      }
    });
    await at(page, "/app/journal?d=2001-02-11");

    // Only Page is swiped through: at Month the same flick leaves the address as it is.
    await page.goto("/app/journal?d=2001-02-14&z=month");
    await workLocally(page);
    const month = page.getByRole("region", { name: /February 2001/ });
    await expect(month).toBeVisible();
    await swipeRight(month);
    await at(page, "/app/journal?d=2001-02-14&z=month");
  });
});

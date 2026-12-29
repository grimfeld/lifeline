import { expect, type Locator, type Page } from "@playwright/test";
import { test } from "./support/test";
import { openPalette } from "./support/palette";
import { TEMPLATE, calendar, calendarTile, dayStrip, expectCalendarAt, linkHeadings, openDay, openPeriod, seedJournal, sidebar, titlesOf, workLocally } from "./support/journal";
import { CORE_URL } from "./support/seed";

/**
 * Journal navigation (spec #204, ADR 0088): getting about the Journal over
 * years of Days. Each ticket of the spec adds its own `describe` here; the
 * seeding and finding helpers are in `support/journal.ts`.
 */

test.describe("Journal navigation · the sidebar stays (#206)", () => {
  // Desktop only (no phone tag): the margin, and a period's column, are columns from `lg` only.
  test("a date with no Day, and a period with no review, keep the calendar, Reviews and On this day, without Links or Backlinks", async ({ page }) => {
    await seedJournal(page, {
      persons: ["Ada Lovelace"],
      days: { "2000-02-14": "A year ago today.", "2001-02-13": "Lunch with [[Ada Lovelace]]." },
    });

    // A written Day: the sidebar leads with its links.
    await openDay(page, "2001-02-13");
    await expect(sidebar(page)).toBeVisible();
    await expect(sidebar(page).getByText("Backlinks · 0")).toBeVisible();

    await openDay(page, "2001-02-14");
    await expect(page.getByText("Nothing written on")).toBeVisible();
    const side = sidebar(page);
    await expect(side).toBeVisible();
    await expect(side.getByRole("button", { name: "2001-02-14" })).toHaveAttribute("aria-current", "date");
    await expect(side.getByRole("heading", { name: "Reviews" })).toBeVisible();
    await expect(side.getByRole("link", { name: /^Month February/ })).toBeVisible();
    await expect(side.getByRole("heading", { name: "On this day" })).toBeVisible();
    await expect(side.getByText("A year ago today.")).toBeVisible();
    await expect(linkHeadings(page)).toHaveCount(0);
    expect(await titlesOf(page, "daily")).not.toContain("2001-02-14");

    // A period with no review keeps its sidebar too, with its Reports: who came up in it.
    await openPeriod(page, "2001-02");
    await expect(page.getByText("No review of")).toBeVisible();
    await expect(side).toBeVisible();
    await expect(calendar(page).locator("[aria-current]")).toHaveCount(0);
    await expect(side.getByText("Ada Lovelace")).toBeVisible();
    await expect(linkHeadings(page)).toHaveCount(0);
    expect(await titlesOf(page, "month")).not.toContain("2001-02");
  });
});

/** The calendar pages by itself (#210): its arrows move the calendar, never the open Day. */
test.describe("Journal navigation · the calendar pages by itself (#210)", () => {
  const DAY = "/app/journal?d=2001-02-14";
  const atDay = (page: Page) => expect(page).toHaveURL((u) => u.pathname + u.search === DAY);

  test("the arrows page the calendar and leave the Day and the URL put; picking a day opens it", async ({ page }) => {
    await seedJournal(page, { days: { "2001-02-14": "Valentine's.", "2001-04-02": "April showers.", "2000-06-21": "Midsummer." } });
    await openDay(page, "2001-02-14");
    await expectCalendarAt(page, "February 2001");

    // Each click waits for its month, so two quick clicks can't be read as one.
    await calendar(page).getByRole("button", { name: "Next month" }).click();
    await expectCalendarAt(page, "March 2001");
    await calendar(page).getByRole("button", { name: "Next month" }).click();
    await expectCalendarAt(page, "April 2001");
    // April's days are shown, its written Day marked; the open Day is still February's.
    await expect(calendarTile(calendar(page), "2001-04-02")).toHaveAccessibleName(/, written$/);
    await atDay(page);
    await expect(page.getByText("Valentine's.")).toBeVisible();

    await calendar(page).getByRole("button", { name: "Previous month" }).click();
    await expectCalendarAt(page, "March 2001");
    // A month with nothing written keeps the sidebar.
    await expect(sidebar(page)).toBeVisible();

    await calendar(page).getByRole("button", { name: "Previous year" }).click();
    await expectCalendarAt(page, "March 2000");
    await atDay(page);

    // Open a Day by other means: the calendar returns to its month.
    await page.getByRole("button", { name: "Next day" }).click();
    await expect(page).toHaveURL(/d=2001-02-15/);
    await expectCalendarAt(page, "February 2001");
    await expect(calendarTile(calendar(page), "2001-02-15")).toHaveAttribute("aria-current", "date");

    // Picking a day in a paged-to month opens that Day, and the calendar stays on its month.
    for (let i = 0; i < 8; i++) {
      await calendar(page).getByRole("button", { name: "Previous month" }).click();
    }
    await expectCalendarAt(page, "June 2000");
    await calendarTile(calendar(page), "2000-06-21").click();
    await expect(page).toHaveURL(/d=2000-06-21/);
    await expect(page.getByText("Midsummer.")).toBeVisible();
    await expectCalendarAt(page, "June 2000");
    await expect(calendarTile(calendar(page), "2000-06-21")).toHaveAttribute("aria-current", "date");
  });
});

/**
 * The calendar zooms out (#211): the month's title shows the year's months,
 * the year's title the years from the earliest written Day's to this year;
 * picking zooms back in. Written months and years are marked; a Template-only
 * Day marks nothing. Which years are listed and marked is `calendarZoom.test.ts`'s.
 */
test.describe("Journal navigation · the calendar zooms out (#211)", () => {
  const DAYS = {
    "1997-06-02": "The earliest.",
    "1999-05-01": TEMPLATE, // made, never written in: marks neither May nor 1999
    "2001-02-14": "Valentine's.",
  };
  const DAY = "/app/journal?d=2001-02-14";
  const atDay = (page: Page) => expect(page).toHaveURL((u) => u.pathname + u.search === DAY);
  /** A month or year tile (named `2001-02`, `2001`) or a day cell, in the calendar. */
  const tile = (page: Page, name: string) => calendarTile(calendar(page), name);

  test("the month's title shows the year's months, written ones marked; picking one shows its days", async ({ page }) => {
    await seedJournal(page, { days: DAYS });
    await openDay(page, "2001-02-14");

    // The month title zooms out; it no longer opens the Month review.
    await expect(calendar(page).getByRole("link")).toHaveCount(0);
    await calendar(page).getByRole("button", { name: "February 2001" }).click();
    await expectCalendarAt(page, "2001");
    await atDay(page);
    await expect(tile(page, "2001-02")).toHaveAccessibleName(/, written$/);
    await expect(tile(page, "2001-02")).toHaveAttribute("aria-current", "date");
    await expect(tile(page, "2001-03")).not.toHaveAccessibleName(/written/);

    // The arrows page by years now.
    await calendar(page).getByRole("button", { name: "Previous year" }).click();
    await expectCalendarAt(page, "2000");
    await calendar(page).getByRole("button", { name: "Previous year" }).click();
    await expectCalendarAt(page, "1999");
    // A month holding only a Template-only Day isn't marked.
    await expect(tile(page, "1999-05")).not.toHaveAccessibleName(/written/);
    await calendar(page).getByRole("button", { name: "Next year" }).click();
    await calendar(page).getByRole("button", { name: "Next year" }).click();
    await expectCalendarAt(page, "2001");

    await tile(page, "2001-02").click();
    await expectCalendarAt(page, "February 2001");
    await expect(tile(page, "2001-02-14")).toHaveAttribute("aria-current", "date");
    await atDay(page);

    // Zoomed out, opening another Day brings the calendar back to its month's days.
    await calendar(page).getByRole("button", { name: "February 2001" }).click();
    await expectCalendarAt(page, "2001");
    await page.getByRole("button", { name: "Next day" }).click();
    await expectCalendarAt(page, "February 2001");
    await expect(tile(page, "2001-02-15")).toHaveAttribute("aria-current", "date");
  });
});

test.describe("Journal navigation · written Days (#205)", () => {
  // March 1999: a month nothing else in the store uses.
  const DAYS = {
    "1999-03-03": TEMPLATE, // made, never written in
    "1999-03-04": "```daylog\n```\n", // its daylog block alone
    "1999-03-05": `${TEMPLATE}A walk by the river.`,
    "1999-03-07": `${TEMPLATE}Rain.`,
  };

  test("a period's Day list calls a Template-only Day not written", async ({ page }) => {
    await seedJournal(page, { days: DAYS });
    await openPeriod(page, "1999-03");
    const row = (date: string) => page.locator(`a[href="/app/journal?d=${date}"]`).filter({ hasText: "1999" });
    await expect(row("1999-03-05")).toBeVisible();
    await expect(row("1999-03-03")).toContainText("not written");
    await expect(row("1999-03-04")).toContainText("not written");
    await expect(row("1999-03-05")).not.toContainText("not written");
    await expect(row("1999-03-05")).toContainText("A walk by the river.");
  });
});

/**
 * Skipping the gaps (#208): an unwritten date's page offers the nearest
 * written Day before and after it, each with its date; Template-only Days are
 * skipped, and a direction with no written Day offers nothing (`nearest.test.ts`).
 */
test.describe("Journal navigation · the nearest written Days (#208)", () => {
  // February–March 1998: a stretch nothing else in the store uses.
  const DAYS = {
    "1998-02-04": "Marie wrote back.",
    "1998-02-20": TEMPLATE, // made, never written in: skipped
    "1998-03-13": `${TEMPLATE}Rain.`,
  };
  const before = (page: Page) => page.getByRole("link", { name: /^Previous written Day/ });
  const after = (page: Page) => page.getByRole("link", { name: /^Next written Day/ });

  test("an unwritten date between two written Days offers both, and each opens its Day", async ({ page }) => {
    await seedJournal(page, { days: DAYS });
    await openDay(page, "1998-02-25");
    await expect(page.getByRole("button", { name: "Start writing" })).toBeVisible();
    await expect(before(page)).toContainText("1998");
    await expect(after(page)).toContainText("1998");
    await before(page).click();
    await expect(page).toHaveURL(/\?d=1998-02-04$/);
    await expect(page.locator(".cm-content")).toContainText("Marie wrote back.");

    await openDay(page, "1998-02-25");
    await after(page).click();
    await expect(page).toHaveURL(/\?d=1998-03-13$/);
    await expect(page.locator(".cm-content")).toContainText("Rain.");
  });
});

/**
 * The palette's date row (ADR 0088, #207): typing a date or a period key puts
 * one row first, in human form; Enter opens that page and makes nothing. What
 * each form reads as, and what offers no row, is `periods.test.ts`'s (`journalPageOf`).
 */
test.describe("Journal navigation · a date typed in the palette (#207)", () => {
  // Desktop only (no phone tag): the palette is opened with Mod+K, on the desk (ADR 0021).
  // Labels read as in the spec ("Tuesday 14 March 2023"), whatever this machine's locale.
  test.use({ locale: "en-GB" });

  async function typeInPalette(page: Page, query: string) {
    await openPalette(page);
    await page.getByRole("dialog").getByRole("combobox").fill(query);
  }

  const options = (page: Page) => page.getByRole("dialog").getByRole("option");

  test("2023 ranks above a Document and a Screen called 2023", async ({ page }) => {
    await page.goto("/screens");
    await workLocally(page);
    await page.evaluate(
      async ({ coreUrl }) => {
        const core = await import(/* @vite-ignore */ coreUrl);
        await core.createDocument({ type: "thought", title: "2023", body: "A thought called 2023." });
        await core.put("screens", { id: "e2e-jn-2023", name: "2023", layout: [], sort: 1, workspace: core.currentWorkspaceId() });
      },
      { coreUrl: CORE_URL },
    );
    await typeInPalette(page, "2023");
    // The Screen called 2023 is matched too: the Year's row still comes first.
    await expect(page.getByRole("option", { name: "2023", exact: true })).toBeVisible();
    await expect(options(page).first()).toHaveAccessibleName("2023 Journal");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL((u) => u.pathname === "/app/journal/p/2023");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    expect(await titlesOf(page, "year")).not.toContain("2023");
  });
});

/**
 * "Go to date…" finds the date row by name, and every review is one Command
 * away (#212).
 */
test.describe("Journal navigation · Go to date and the review Commands (#212)", () => {
  test.use({ locale: "en-GB" });

  const palette = (page: Page) => page.getByRole("dialog");
  const query = (page: Page) => palette(page).getByRole("combobox");

  async function pickByName(page: Page, name: string) {
    await openPalette(page);
    await query(page).fill(name);
    await expect(palette(page).getByRole("option", { name: new RegExp(`^${name}`) })).toBeVisible();
    await expect(palette(page).getByRole("option").first()).toContainText(name);
    await page.keyboard.press("Enter");
  }

  test("picking Go to date… leaves the palette open, empty and focused, ready for a date", async ({ page }) => {
    await page.goto("/screens");
    await workLocally(page);
    // It is listed as soon as the palette opens.
    await openPalette(page);
    await expect(palette(page).getByRole("option", { name: /^Go to date…/ })).toBeAttached();
    await page.keyboard.press("Escape");
    await expect(palette(page)).toHaveCount(0);

    await pickByName(page, "Go to date…");
    await expect(palette(page)).toBeVisible();
    await expect(query(page)).toHaveValue("");
    await expect(query(page)).toBeFocused();
    await page.keyboard.type("2023-03-14");
    await expect(palette(page).getByRole("option").first()).toContainText("Tuesday 14 March 2023");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL((u) => u.pathname + u.search === "/app/journal?d=2023-03-14");
    await expect(palette(page)).toHaveCount(0);
  });

  // The review Commands are one flow, each a link to its stretch: the quarter's stands for the others.
  test("Open this quarter's review opens the current quarter", async ({ page }) => {
    const now = new Date();
    const quarter = `${now.getFullYear()}-Q${Math.floor(now.getMonth() / 3) + 1}`;
    await page.goto("/screens");
    await workLocally(page);
    await pickByName(page, "Open this quarter's review");
    await expect(page).toHaveURL((u) => u.pathname === `/app/journal/p/${quarter}`);
    await expect(palette(page)).toHaveCount(0);
  });
});

/**
 * Keyboard paging (#213): Alt+←/→ steps a Day by a calendar day and a period
 * by one of its kind; Alt+Shift+←/→ skips to the nearest written Day or the
 * nearest period with a review, and does nothing past the last one
 * (`paging.test.ts`). Never while typing: Esc leaves the editor first.
 */
test.describe("Journal navigation · keyboard paging (#213)", () => {
  // May–July 1997: a stretch nothing else in the store uses.
  const DAYS = {
    "1997-05-02": "Swifts are back.",
    "1997-05-09": TEMPLATE, // made, never written in: skipped
    "1997-05-20": "Hay in.",
  };
  const dayUrl = (date: string) => (u: URL) => u.searchParams.get("d") === date;

  test("on a Day, Alt+←/→ step a calendar day and Alt+Shift+←/→ skip to the nearest written Day", async ({ page }) => {
    await seedJournal(page, { days: DAYS });
    await openDay(page, "1997-05-12");
    await page.keyboard.press("Alt+ArrowRight");
    await expect(page).toHaveURL(dayUrl("1997-05-13"));
    await page.keyboard.press("Alt+ArrowLeft");
    await expect(page).toHaveURL(dayUrl("1997-05-12"));
    await page.keyboard.press("Alt+Shift+ArrowLeft"); // past the Template-only 9 May
    await expect(page).toHaveURL(dayUrl("1997-05-02"));
    await page.keyboard.press("Alt+Shift+ArrowRight");
    await expect(page).toHaveURL(dayUrl("1997-05-20"));
  });

  test("they do nothing in the editor or the date picker; Esc leaves the editor so they page", async ({ page }) => {
    await seedJournal(page, { days: DAYS });
    await openDay(page, "1997-05-20");
    await page.locator(".cm-content").click();
    await page.keyboard.press("Alt+ArrowRight");
    await page.keyboard.press("Alt+Shift+ArrowLeft");
    await expect(page.locator(".cm-content")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(page.locator(".cm-content")).not.toBeFocused();
    await page.keyboard.press("Alt+ArrowRight"); // one day on: the keys in the editor did nothing
    await expect(page).toHaveURL(dayUrl("1997-05-21"));

    // The Jump to date picker is a dialog: the keys stay the calendar's while it is open.
    await page.getByRole("button", { name: /^Jump to date/ }).click();
    const calendar = page.locator('[data-slot="popover-content"] [data-slot="calendar"]');
    await expect(calendar).toBeVisible();
    await page.keyboard.press("Alt+Shift+ArrowLeft");
    await page.keyboard.press("Escape");
    await expect(calendar).toBeHidden();
    await expect(page).toHaveURL(dayUrl("1997-05-21"));
    await page.keyboard.press("Alt+ArrowLeft"); // one day back: the keys in the picker did nothing
    await expect(page).toHaveURL(dayUrl("1997-05-20"));
  });
});

/** A Day opens on its words (#889, ADR 0144): What happened sits folded under the date, and the Day's own block is left out of its text. */
test.describe("Journal navigation · What happened under the date (#889)", () => {
  test("folded on each open with its count, it unfolds to the Daylog's lines, and a line leads to its source", { tag: "@also-phone" }, async ({ page }) => {
    const ids = await seedJournal(page, {
      days: { "2001-03-10": `${TEMPLATE}A picnic.`, "2001-03-11": "Rain all day." },
      memories: { "2001-03-10": "Picnic by the river" },
    });
    await openDay(page, "2001-03-10");
    const fold = dayStrip(page).getByRole("button", { name: "What happened · 1", exact: true });
    await expect(fold).toHaveAttribute("aria-expanded", "false");
    // The Template's plain block is not drawn a second time in the text.
    await expect(page.locator(".cm-daylog")).toHaveCount(0);
    const line = dayStrip(page).getByRole("link", { name: /Picnic by the river/ });
    await expect(line).toBeHidden();

    await fold.click();
    await expect(fold).toHaveAttribute("aria-expanded", "true");
    await expect(line).toBeVisible();

    // Another Day opens folded too, and one with nothing recorded says so.
    await page.getByRole("button", { name: "Next day" }).click();
    await expect(dayStrip(page).getByText("Nothing recorded this day")).toBeVisible();
    await page.getByRole("button", { name: "Previous day" }).click();
    await expect(fold).toHaveAttribute("aria-expanded", "false");

    await fold.click();
    await line.click();
    await expect(page).toHaveURL((u) => u.pathname === `/app/journal/memories/${ids["Picnic by the river"]}`);
  });
});

/** A date with no Day has the same date line and strip, and looking at them makes nothing (ADR 0144). */
test.describe("Journal navigation · the strip on a date with no Day (#887)", () => {
  test.use({ locale: "en-GB" });

  test("an unwritten date shows its date line and strip above Nothing written, and stays unmade", { tag: "@also-phone" }, async ({ page }) => {
    await seedJournal(page, { memories: { "2001-05-10": "Lilacs out" } });
    const ahead = `${new Date().getFullYear() + 2}-03-10`;
    const event = await page.evaluate(
      async ({ coreUrl, date }) => {
        const core = await import(/* @vite-ignore */ coreUrl);
        return (await core.createDocument({ type: "event", title: "Ferry to Naxos", fields: { date } })).title as string;
      },
      { coreUrl: CORE_URL, date: ahead },
    );

    await openDay(page, "2001-05-10");
    await expect(page.getByRole("heading", { level: 1, name: "Thursday 10 May 2001 · W19", exact: true })).toBeVisible();
    await expect(page.getByText("Nothing written on")).toBeVisible();
    await expect(dayStrip(page).getByRole("button", { name: "Mood", exact: true })).toBeVisible();
    await expect(dayStrip(page).getByText("0 words", { exact: true })).toBeVisible();
    await dayStrip(page).getByRole("button", { name: "What happened · 1", exact: true }).click();
    await expect(dayStrip(page).getByRole("link", { name: /Lilacs out/ })).toBeVisible();

    await openDay(page, ahead);
    await expect(page.getByRole("heading", { level: 1, name: / · ahead$/ })).toBeVisible();
    await dayStrip(page).getByRole("button", { name: "Planned · 1", exact: true }).click();
    await expect(dayStrip(page).getByRole("link", { name: new RegExp(event) })).toBeVisible();
    await expect(dayStrip(page).getByRole("button", { name: /Mood/ })).toHaveCount(0);

    const days = await titlesOf(page, "daily");
    expect(days).not.toContain("2001-05-10");
    expect(days).not.toContain(ahead);
  });
});

/**
 * A thumb's 44 px, measured once the Sheet has settled: polled, as it slides in, and
 * rounded to the pixel, as a scaled layout can land a hair under it (43.99997).
 */
async function expectThumb(target: Locator, side: "height" | "both", message: string) {
  await expect
    .poll(async () => {
      const box = await target.boundingBox();
      return box ? Math.round(side === "height" ? box.height : Math.min(box.width, box.height)) : 0;
    }, { message })
    .toBeGreaterThanOrEqual(44);
}

/** On a phone the strip's controls take a thumb, and an unfolded What happened gives way to the writing (ADR 0064, 0144). */
test.describe("Journal navigation · the strip on a phone (#887)", () => {
  test("What happened and Mood take a tap over 44px, and a long list leaves the text room and folds for it", { tag: "@phone" }, async ({ page }) => {
    await seedJournal(page, { days: { "2001-06-10": `${TEMPLATE}A picnic.` }, memories: { "2001-06-10": "Memory 0" } });
    await page.evaluate(
      async ({ coreUrl }) => {
        const core = await import(/* @vite-ignore */ coreUrl);
        for (let i = 1; i < 31; i++) await core.createDocument({ type: "memories_memory", title: `Memory ${i}`, folder: "Memories", fields: { date: "2001-06-10", about: [] } });
      },
      { coreUrl: CORE_URL },
    );
    await page.setViewportSize({ width: 360, height: 640 });
    await openDay(page, "2001-06-10");
    const fold = dayStrip(page).getByRole("button", { name: "What happened · 31", exact: true });
    const text = page.locator(".cm-content");
    await expect(text).toContainText("A picnic.");
    for (const control of [fold, dayStrip(page).getByRole("button", { name: "Mood", exact: true })]) {
      await expect(control).toBeVisible();
      // What a tap would hit, not the box: a neighbour over its edge takes the tap.
      const height = await control.evaluate((el) => {
        const box = el.getBoundingClientRect();
        let hit = 0;
        for (let y = box.top - 30; y < box.bottom + 30; y += 0.5) if (el.contains(document.elementFromPoint(box.left + box.width / 2, y))) hit += 0.5;
        return hit;
      });
      expect(height).toBeGreaterThanOrEqual(44);
    }

    await fold.tap();
    await expect(fold).toHaveAttribute("aria-expanded", "true");
    const last = dayStrip(page).getByRole("link").last();
    await last.scrollIntoViewIfNeeded();
    await expect(last).toBeInViewport();
    expect(await page.locator(".cm-scroller").evaluate((el) => el.clientHeight)).toBeGreaterThan(150);
    // The foot (#888) steps aside while the list is unfolded, and while you write.
    const foot = page.getByRole("navigation", { name: "Day before and after" });
    await expect(foot).toBeHidden();

    await text.getByText("A picnic.").tap();
    await expect(text).toBeFocused();
    await expect(fold).toHaveAttribute("aria-expanded", "false");
    await expect(foot).toBeHidden();
    await fold.tap();
    await expect(fold).toHaveAttribute("aria-expanded", "true");
  });
});

/** A Day's date line reads with its week, and its words are counted as they are typed (#891). */
test.describe("Journal navigation · the date line and the word count (#891)", () => {
  test.use({ locale: "en-GB" });

  test("the date is the page's title with its week, and the count follows typing", { tag: "@also-phone" }, async ({ page }) => {
    await seedJournal(page, { days: { "2001-04-10": `${TEMPLATE}A picnic.` } });
    await openDay(page, "2001-04-10");
    await expect(page.getByRole("heading", { level: 1, name: "Tuesday 10 April 2001 · W15", exact: true })).toBeVisible();
    await expect(dayStrip(page).getByText("2 words", { exact: true })).toBeVisible();

    await page.locator(".cm-content").getByText("A picnic.").click();
    await page.keyboard.press("End");
    await page.keyboard.type(" Then rain");
    await expect(dayStrip(page).getByText("4 words", { exact: true })).toBeVisible();

    await page.goto("/app/journal");
    await workLocally(page);
    await expect(page.getByRole("heading", { level: 1, name: / · W\d{2} · today$/ })).toBeVisible();
  });
});

/** The Day's Mood under its date (#890, ADR 0144): read through the day mark, set in Mood's own dialog. */
test.describe("Journal navigation · the Mood under the date (#890)", () => {
  test("a Day's Mood is set, changed and cleared from its page, through Mood's dialog on that date", { tag: "@also-phone" }, async ({ page }) => {
    await seedJournal(page, { days: { "2001-03-12": "A quiet day." } });
    await openDay(page, "2001-03-12");
    const mood = (name: string) => dayStrip(page).getByRole("button", { name, exact: true });

    await mood("Mood").click();
    const dialog = page.getByRole("dialog", { name: "How was it?" });
    // Mood's own dialog, opened on the Day's date, not today.
    await expect(dialog.getByText(/12 Mar 2001/)).toBeVisible();
    await dialog.getByRole("button", { name: "Good", exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(mood("Mood: 🙂 Good")).toBeVisible();

    await mood("Mood: 🙂 Good").click();
    await dialog.getByRole("button", { name: "Great", exact: true }).click();
    await expect(mood("Mood: 😄 Great")).toBeVisible();

    await mood("Mood: 😄 Great").click();
    await dialog.getByRole("button", { name: "Clear this day" }).click();
    await expect(mood("Mood")).toBeVisible();
  });
});

/** The margin beside a Day (#892): at the desk one button, or Ctrl+\, shows and hides it, and this device keeps the choice. */
test.describe("Journal navigation · the margin at the desk (#892)", () => {
  // Desktop only (no phone tag): the margin is a column at the desk; a phone opens it as a Sheet.
  test("the button and Ctrl+\\ show and hide the margin, its graph among the links; hidden, the button counts the unlinked names and a reload keeps it hidden", async ({ page }) => {
    await seedJournal(page, {
      persons: ["Ada Lovelace", "Charles Babbage"],
      days: { "1998-03-03": "Tea with [[Ada Lovelace]]; Charles Babbage came too." },
    });
    await openDay(page, "1998-03-03");
    const margin = sidebar(page);
    await expect(margin).toBeVisible();
    // The local graph sits in the margin's links: the Day and Ada.
    await expect(margin.getByRole("heading", { name: "Graph" })).toBeVisible();

    // The Day's column, and the row it sits in beside the margin.
    const day = page.getByRole("navigation", { name: "Day before and after" }).locator("..");

    await page.getByRole("button", { name: "Hide margin (Ctrl+\\)" }).click();
    await expect(margin).toBeHidden();
    await expect(page.getByRole("button", { name: "Show margin, 1 unlinked (Ctrl+\\)" })).toBeVisible();
    // Hidden, the Day keeps a readable width (max-w-3xl), centred in the room the margin left.
    const hidden = (await day.boundingBox())!;
    const row = (await day.locator("..").boundingBox())!;
    expect(hidden.width, "the hidden margin leaves the Day at most 768 px wide").toBeLessThanOrEqual(768);
    expect(row.width, "the room is wider than the Day: the readable width holds it, not the window").toBeGreaterThan(hidden.width);
    expect(Math.abs(hidden.x - row.x - (row.x + row.width - hidden.x - hidden.width)), "the Day is centred").toBeLessThanOrEqual(1);
    // In a narrower Window, where the margin is a Sheet, the Day keeps the narrow layout's full width, hidden or not.
    await page.setViewportSize({ width: 1220, height: 800 });
    await expect(page.getByRole("button", { name: "Margin, 1 unlinked", exact: true })).toBeVisible();
    const narrowRow = (await day.locator("..").boundingBox())!;
    expect(narrowRow.width, "the narrow Window's room is wider than the readable width").toBeGreaterThan(768);
    expect((await day.boundingBox())!.width, "the Day fills the narrow Window's room").toBeGreaterThanOrEqual(narrowRow.width - 1);
    await page.setViewportSize({ width: 1280, height: 800 });

    await openDay(page, "1998-03-03"); // a fresh load, through the sign-in screen
    await expect(page.getByRole("button", { name: "Show margin, 1 unlinked (Ctrl+\\)" })).toBeVisible();
    await expect(margin).toBeHidden();

    await page.keyboard.press("Control+Backslash");
    await expect(margin).toBeVisible();
    await expect(page.getByRole("button", { name: "Hide margin (Ctrl+\\)" })).toBeVisible();

    // In a dialog (the palette) the key is the dialog's: the margin stays.
    await openPalette(page);
    await page.keyboard.press("Control+Backslash");
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toBeHidden();
    await expect(margin).toBeVisible();
    await expect(page.getByRole("button", { name: "Hide margin (Ctrl+\\)" })).toBeVisible();

    // The key works while writing too, and leaves the caret where it was.
    await page.locator(".cm-content").click();
    await page.keyboard.press("Control+Backslash");
    await expect(margin).toBeHidden();
    await expect(page.locator(".cm-content")).toBeFocused();
    await page.getByRole("button", { name: /^Show margin/ }).click();
    await expect(margin).toBeVisible();

    // Hidden with the focus in it, the margin leaves the focus on its button, not at the page's top.
    await margin.getByRole("button", { name: "Link", exact: true }).focus();
    await page.keyboard.press("Control+Backslash");
    await expect(margin).toBeHidden();
    await expect(page.getByRole("button", { name: /^Show margin/ })).toBeFocused();
  });

  test("a written review is marked in the margin's Reviews, and a period's column keeps its links without the Day's graph", async ({ page }) => {
    await seedJournal(page, {
      persons: ["Ada Lovelace"],
      reviews: { "1998-Q2": "A quarter with [[Ada Lovelace]] in it." },
      days: { "1998-05-05": "Tea with [[Ada Lovelace]]." },
    });
    await openDay(page, "1998-05-05");
    const margin = sidebar(page);
    await expect(margin.getByRole("heading", { name: "Graph" })).toBeVisible();
    // The written review says so to a screen reader too; the month, unwritten, doesn't.
    await expect(margin.getByRole("link", { name: /^Quarter / })).toHaveAccessibleName(/, written$/);
    await expect(margin.getByRole("link", { name: /^Month / })).not.toHaveAccessibleName(/, written$/);

    await openPeriod(page, "1998-Q2");
    await expect(margin.getByRole("heading", { name: /^Backlinks/ })).toBeVisible();
    await expect(margin.getByRole("heading", { name: "Graph" })).toHaveCount(0);
  });
});

/**
 * The foot of a Day's page (#894): the day before and the day after, written
 * or not. A date with no Day still offers Start writing and its nearest written
 * Days, and opening it from the foot makes nothing.
 */
test.describe("Journal navigation · the foot of the page (#894)", () => {
  test.use({ locale: "en-GB" });
  const foot = (page: Page) => page.getByRole("navigation", { name: "Day before and after" });

  test("the foot leads to the day before and the day after, and an unwritten one makes nothing", { tag: "@also-phone" }, async ({ page }) => {
    await seedJournal(page, { days: { "1997-05-10": "Sea fog.", "1997-05-20": "Sun at last." } });
    await openDay(page, "1997-05-10");

    await foot(page).getByRole("link", { name: "Next Day, Sunday 11 May 1997" }).click();
    await expect(page).toHaveURL(/\?d=1997-05-11$/);
    await expect(page.getByRole("button", { name: "Start writing" })).toBeVisible();
    await expect(page.getByRole("link", { name: /^Next written Day/ })).toBeVisible();

    await foot(page).getByRole("link", { name: "Previous Day, Saturday 10 May 1997, written" }).click();
    await expect(page).toHaveURL(/\?d=1997-05-10$/);
    await expect(page.locator(".cm-content")).toContainText("Sea fog.");
    expect(await titlesOf(page, "daily")).not.toContain("1997-05-11");
  });

  test("on a phone the foot reads short dates in full, and steps aside while you write so the caret stays in sight over the keyboard", { tag: "@phone" }, async ({ page }) => {
    const lines = Array.from({ length: 40 }, (_, i) => `Line ${i + 1} of a long day.`);
    await seedJournal(page, { days: { "1997-09-16": lines.join("\n\n"), "1997-09-17": "Rain." } });
    await openDay(page, "1997-09-16");
    const next = foot(page).getByRole("link", { name: "Next Day, Wednesday 17 September 1997, written" });
    await expect(next).toHaveText(/^Wed 17 Sept?$/);
    for (const label of await foot(page).locator(".truncate").all()) {
      expect(await label.evaluate((el) => el.scrollWidth - el.clientWidth), "the foot's date is not cut").toBeLessThanOrEqual(0);
    }

    const text = page.locator(".cm-content");
    await page.locator(".cm-line", { hasText: "Line 6 of" }).tap();
    await expect(text).toBeFocused();
    await expect(foot(page)).toBeHidden();
    const bar = page.getByRole("toolbar", { name: "Markdown actions" });
    const caretInSight = async () => {
      const [caret, scroller, keys] = await Promise.all([page.locator(".cm-cursor-primary"), page.locator(".cm-scroller"), bar].map((l) => l.boundingBox()));
      return caret!.y >= scroller!.y && caret!.y + caret!.height <= keys!.y;
    };
    // The heights an open keyboard leaves a small phone.
    for (const height of [290, 310, 330, 345]) {
      await page.setViewportSize({ width: 390, height });
      // At a person's pace: the first key folds the page's header (200ms), and a burst inside that isn't scrolled to until the next key.
      await page.keyboard.type(" more words", { delay: 100 });
      await expect.poll(caretInSight, `the caret stays in sight while typing at ${height}px`).toBe(true);
    }

    // Out of the text it is back, and a tap on it follows it.
    await page.setViewportSize({ width: 390, height: 664 });
    await page.keyboard.press("Escape");
    await expect(text).not.toBeFocused();
    await next.tap();
    await expect(page).toHaveURL(/\?d=1997-09-17$/);
  });
});

/**
 * The margin on a phone (#893): one button in the Phone dock opens it as a
 * bottom Sheet whose tabs, in view along its bottom, are Links, Calendar, Reviews
 * and On this day. Following anything in it closes it.
 */
test.describe("Journal navigation · the margin's Sheet on a phone (#893)", { tag: "@phone" }, () => {
  const sheet = (page: Page) => page.getByRole("dialog", { name: "Margin" });
  const openMargin = async (page: Page, name: string | RegExp = /^Margin/) => {
    await page.getByRole("button", { name }).click();
    await expect(sheet(page)).toBeVisible();
  };
  const showTab = async (page: Page, tab: string) => {
    await sheet(page).getByRole("tab", { name: tab, exact: true }).click();
  };

  test("the dock's Margin button opens Links, Calendar, Reviews and On this day, and following a date, a review or a day closes it", async ({ page }) => {
    await seedJournal(page, {
      persons: ["Ada Lovelace", "Charles Babbage"],
      days: { "1998-03-03": "Tea with [[Ada Lovelace]]; Charles Babbage came too.", "1997-03-03": "A year before, by the sea." },
    });
    await openDay(page, "1998-03-03");
    // No column on a phone, not even hidden: its graph would run unseen.
    await expect(page.locator("aside[aria-label='Journal']")).toHaveCount(0);

    // The button counts the names not linked, and is a thumb's size.
    const button = page.getByRole("button", { name: "Margin, 1 unlinked" });
    const box = await button.boundingBox();
    expect(Math.min(box!.width, box!.height), "the Margin button is at least 44 px each way").toBeGreaterThanOrEqual(44);
    await openMargin(page, "Margin, 1 unlinked");

    // Links first: the unlinked names, the backlinks and the local graph.
    const tabs = sheet(page).getByRole("tablist", { name: "Part of the margin" }).getByRole("tab");
    await expect(tabs).toHaveText(["Links", "Calendar", "Reviews", "On this day"]);
    for (const tab of await tabs.all()) await expectThumb(tab, "both", "the tabs are at least 44 px each way");
    await expect(sheet(page).getByRole("tab", { name: "Links", selected: true })).toBeFocused();
    await expect(sheet(page).getByRole("heading", { name: "Graph" })).toBeVisible();
    await expectThumb(sheet(page).getByRole("button", { name: "2 steps" }), "both", "the graph's steps are at least 44 px each way");
    // The arrow keys move between the tabs, round from the last to the first.
    await page.keyboard.press("ArrowLeft");
    await expect(sheet(page).getByRole("tab", { name: "On this day", selected: true })).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await expect(sheet(page).getByRole("tab", { name: "Links", selected: true })).toBeFocused();

    // On this day: following the year before opens it and closes the Sheet.
    await showTab(page, "On this day");
    await sheet(page).getByRole("link", { name: /A year before, by the sea\./ }).click();
    await expect(page).toHaveURL(/\?d=1997-03-03$/);
    await expect(sheet(page)).toBeHidden();
    // It reopens on the part last used, on the next Day too.
    await openMargin(page);
    await expect(sheet(page).getByRole("tab", { name: "On this day", selected: true })).toBeVisible();

    // Calendar: its arrows page it and keep the Sheet; a picked day opens and closes it.
    await openDay(page, "1998-03-03");
    await openMargin(page);
    await showTab(page, "Calendar");
    await expect(sheet(page).getByRole("tabpanel", { name: "Calendar" })).toBeVisible();
    const cal = sheet(page).getByRole("group", { name: "Calendar" });
    // A thumb's 44 px each way: the arrows, the title and the days.
    for (const target of [cal.getByRole("button", { name: "Next month" }), cal.getByRole("button", { name: "March 1998" }), calendarTile(cal, "1998-03-10")]) {
      await expectThumb(target, "both", "the calendar's arrows, title and days are at least 44 px each way");
    }
    await cal.getByRole("button", { name: "Next month" }).click();
    await expect(cal.getByRole("button", { name: "April 1998" })).toBeVisible();
    await cal.getByRole("button", { name: "Previous month" }).click();
    await calendarTile(cal, "1998-03-10").click();
    await expect(page).toHaveURL(/\?d=1998-03-10$/);
    await expect(sheet(page)).toBeHidden();

    // A date with no Day: no Links, the Sheet opens on the calendar; a review opens and closes it.
    await openMargin(page, "Margin");
    await expect(sheet(page).getByRole("tab")).toHaveText(["Calendar", "Reviews", "On this day"]);
    await expect(sheet(page).getByRole("tab", { name: "Calendar" })).toHaveAttribute("aria-selected", "true");
    await showTab(page, "Reviews");
    await sheet(page).getByRole("link", { name: /^Month March 1998/ }).click();
    await expect(page).toHaveURL(/\/p\/1998-03$/);
    await expect(sheet(page)).toBeHidden();
    expect(await titlesOf(page, "daily")).not.toContain("1998-03-10");

    // The longest month keeps its year in the title, between the four arrows, in a 360 px Sheet.
    await openDay(page, "1998-09-23");
    await openMargin(page, "Margin");
    const title = sheet(page).getByRole("group", { name: "Calendar" }).getByRole("button", { name: "September 1998" });
    await expectThumb(title, "both", "the title is at least 44 px each way");
    const cut = await title.locator("span").evaluate((el) => el.scrollWidth > el.clientWidth);
    expect(cut, "the month's title isn't cut").toBe(false);
  });

  test("the tabs stand on one line at the Sheet's bottom, none cut and nothing to scroll, with a fifth part too", async ({ page }) => {
    await seedJournal(page, { days: { "1998-03-03": "A day." } });
    await openDay(page, "1998-03-03");
    await openMargin(page);
    const list = sheet(page).getByRole("tablist", { name: "Part of the margin" });
    await expect(list.getByRole("tab")).toHaveCount(4);
    // Under the part it picks, by the thumb.
    const below = async () => (await list.boundingBox())!.y - ((await sheet(page).getByRole("tabpanel").boundingBox())!.y);
    await expect.poll(below, { message: "the tabs are under their part" }).toBeGreaterThan(0);
    const cut = () =>
      list.evaluate((el) => {
        const tabs = [...el.querySelectorAll("[role=tab]")];
        const over = [el, ...tabs].filter((x) => x.scrollWidth > x.clientWidth).map((x) => x.textContent);
        const lines = new Set(tabs.map((t) => Math.round(t.getBoundingClientRect().top))).size;
        return { over, lines, narrowest: Math.min(...tabs.map((t) => Math.round(t.getBoundingClientRect().width))) >= 44 };
      });
    const fits = { over: [], lines: 1, narrowest: true };
    expect(await cut()).toEqual(fits);
    // A review's margin has Reports too (spec #901): a fifth tab, drawn here as a copy of one of these.
    await list.evaluate((el) => {
      const fifth = el.querySelector("[role=tab]:last-child")!.cloneNode(true) as HTMLElement;
      fifth.textContent = "Reports";
      el.append(fifth);
    });
    expect(await cut(), "five parts fit").toEqual(fits);
  });
});

/**
 * The palette finds Days by their words (#899): below its Commands, a Day holding
 * what was typed, with the words around it; picking it opens the Day. Which pages
 * are listed (three letters, the Private lock) is `search.test.ts`'s and
 * `PalettePages.test.tsx`'s.
 */
test.describe("Journal navigation · the palette finds Days by their words (#899)", () => {
  // Desktop only (no phone tag): the palette is opened with Mod+K, on the desk (ADR 0021).
  test("a Day holding the words is listed below the Commands, and picking it opens the Day", async ({ page }) => {
    await seedJournal(page, { days: { "1998-02-04": "Marie wrote back. Open today the letter about the lighthouse." } });
    await openPalette(page);
    const palette = page.getByRole("dialog");
    await palette.getByRole("combobox").fill("open today");
    // The Commands lead; the Day that holds the same words comes after every one of them.
    await expect(palette.getByRole("option", { name: /^Open today/ }).first()).toBeVisible();
    const day = palette.getByRole("option", { name: /Open today the letter/ });
    await expect(day).toBeVisible();
    await expect(palette.getByRole("option").last()).toContainText("Open today the letter");
    await day.click();
    await expect(page).toHaveURL(/\?d=1998-02-04$/);
    await expect(page.locator(".cm-content")).toContainText("Marie wrote back.");
  });

  test("a query with a ! is an inline line, not a search: no Pages are listed", async ({ page }) => {
    await seedJournal(page, { days: { "1998-02-04": "Marie wrote back about the lighthouse." } });
    await openPalette(page);
    const palette = page.getByRole("dialog");
    await palette.getByRole("combobox").fill("lighthouse");
    await expect(palette.getByRole("option", { name: /Marie wrote back/ })).toBeVisible();
    await palette.getByRole("combobox").fill("lighthouse !");
    await expect(palette.getByText("Pages", { exact: true })).toHaveCount(0);
    await expect(palette.getByRole("option", { name: /Marie wrote back/ })).toHaveCount(0);
  });
});

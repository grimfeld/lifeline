import { expect, type Locator, type Page } from "@playwright/test";
import { test } from "./support/test";
import { inCore } from "./support/core";
import { openDay, seedJournal, sidebar } from "./support/journal";
import { openPalette } from "./support/palette";

/**
 * Memories (ADR 0136): the Journal's Memories place is a grid of tiles, the
 * newest date first, with an empty state; a tile opens its Memory.
 */

async function workLocally(page: Page) {
  const local = page.getByRole("button", { name: "Work locally" });
  await local.waitFor({ timeout: 3000 }).then(() => local.click(), () => {});
}

async function keep(page: Page, title: string, date: string, folder = "Memories") {
  await inCore(page, async (core, a: { title: string; date: string; folder: string }) => (await core.createDocument({ type: "memories_memory", title: a.title, folder: a.folder, fields: { date: a.date, about: [] } })).id as string, { title, date, folder });
}

test("the Journal's Memories place shows the Memories newest first, and a tile opens its Memory", async ({ page }) => {
  await page.goto("/app/journal/memories");
  await workLocally(page);
  await expect(page.getByRole("heading", { name: "Memories" })).toBeVisible();

  await keep(page, "Old harbour", "2020-05-01");
  await keep(page, "Dancing on the terrace", "2026-06-14");
  const tiles = page.locator("main ul > li > a");
  const dancing = tiles.filter({ hasText: "Dancing on the terrace" });
  const harbour = tiles.filter({ hasText: "Old harbour" });
  await expect(dancing).toHaveCount(1);
  await expect(harbour).toHaveCount(1);
  const titles = await tiles.allInnerTexts();
  expect(titles.findIndex((t) => t.includes("Dancing on the terrace"))).toBeLessThan(titles.findIndex((t) => t.includes("Old harbour")));

  await dancing.click();
  await expect(page).toHaveURL(/\/app\/journal\/memories\/.+/);
  await expect(page.locator("main").getByRole("link", { name: "Memories" })).toBeVisible();
});

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

test("New memory from the palette keeps a photo in the Memory's body, opens it, and shows its tile in the grid", async ({ page }) => {
  await page.goto("/app/journal/memories");
  await workLocally(page);
  await openPalette(page);
  await page.keyboard.type("New memory");
  await page.getByRole("option", { name: /New memory/ }).first().click();
  const dialog = page.getByRole("dialog", { name: "New memory" });
  await dialog.getByLabel("Photo", { exact: true }).setInputFiles({ name: "terrace.png", mimeType: "image/png", buffer: PNG });
  await dialog.getByRole("textbox", { name: "Title" }).fill("Dancing on the terrace");
  await dialog.getByRole("button", { name: "Keep" }).click();
  await expect(page).toHaveURL(/\/app\/journal\/memories\/.+/);

  const body = await inCore(page, async (core) => ((await core.documentsOf("memories_memory")) as { title: string; body: string }[]).find((m) => m.title === "Dancing on the terrace")?.body ?? "", undefined);
  expect(body).toMatch(/!\[\[.+\]\]/);

  await page.goto("/app/journal/memories");
  await expect(page.locator("main ul > li > a").filter({ hasText: "Dancing on the terrace" })).toHaveCount(1);
  await expect(page.locator("main ul > li > a img")).toHaveCount(1);
});

test("from a past Event's Peek, Add a memory keeps a Memory about it, and its thumbnail shows in the panel", async ({ page }) => {
  // Every signed-out load greets with the "You're signed out" notice, which comes
  // once the bound Account is read: a Peek opened before it is hidden under it.
  await page.goto("/vault");
  await page.getByRole("button", { name: "Work locally" }).click();
  const event = await inCore(page, async (core) => (await core.putDocument({ type: "event", title: "Midsummer lunch", date: "2026-03-02", endDate: null, start: null, end: null, notes: "", tags: [] })).id as string, undefined);
  const future = await inCore(page, async (core) => (await core.putDocument({ type: "event", title: "Far away", date: "2099-03-02", endDate: null, start: null, end: null, notes: "", tags: [] })).id as string, undefined);

  await inCore(page, async (core, id: string) => core.openPeek(id), future);
  const ahead = page.getByRole("dialog", { name: "Far away" });
  await expect(ahead).toBeVisible();
  await expect(ahead.getByRole("button", { name: "Add a memory" })).toHaveCount(0);
  await expect(ahead.getByRole("region", { name: "Memories" })).toHaveCount(0);
  await page.keyboard.press("Escape");

  await inCore(page, async (core, id: string) => core.openPeek(id), event);
  const peek = page.getByRole("dialog", { name: "Midsummer lunch" });
  await peek.getByRole("button", { name: "Add a memory" }).click();
  const dialog = page.getByRole("dialog", { name: "New memory" });
  await expect(dialog.getByRole("textbox", { name: "Title" })).toHaveValue("Midsummer lunch");
  await dialog.getByLabel("Photo", { exact: true }).setInputFiles({ name: "lunch.png", mimeType: "image/png", buffer: PNG });
  await dialog.getByRole("button", { name: "Keep" }).click();
  await expect(page).toHaveURL(/\/app\/journal\/memories\/.+/);

  await page.goto("/vault");
  await page.getByRole("button", { name: "Work locally" }).click();
  await inCore(page, async (core, id: string) => core.openPeek(id), event);
  const panel = page.getByRole("dialog", { name: "Midsummer lunch" }).getByRole("region", { name: "Memories" });
  await expect(panel.locator("a img")).toHaveCount(1);
});

/** Below `lg` the Day's margin is a Sheet, opened on its Links from the Margin button. */
async function showDayLinks(page: Page) {
  const links = page.getByRole("button", { name: /^Margin/ });
  if (await links.isVisible()) await links.click();
}

test("a Day shows the Memories dated that day, and no panel when none", { tag: "@also-phone" }, async ({ page }) => {
  await seedJournal(page, { days: { "2001-05-04": "Sunny.", "2001-05-05": "Cloudy." } });
  await keep(page, "Picnic by the canal with a very long title that has to wrap", "2001-05-04");

  await openDay(page, "2001-05-04");
  await showDayLinks(page);
  const panel = page.getByRole("region", { name: "Memories" });
  await expect(panel.getByRole("link", { name: /Picnic by the canal/ })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  await openDay(page, "2001-05-05");
  await showDayLinks(page);
  await expect(page.getByRole("region", { name: "Memories" })).toHaveCount(0);
});

test("a Memory whose photo is gone shows its title-only tile, not a loading placeholder", async ({ page }) => {
  await page.goto("/app/journal/memories");
  await workLocally(page);
  await inCore(page, async (core) => (await core.createDocument({ type: "memories_memory", title: "Lost snapshot", folder: "Memories", body: "![[never-kept.png]]\n", fields: { date: "2026-01-02", about: [] } })).id as string, undefined);
  const tile = page.locator("main ul > li > a").filter({ hasText: "Lost snapshot" });
  await expect(tile).toHaveCount(1);
  await expect(tile.getByRole("img", { name: "Loading photo" })).toHaveCount(0);
});

test("a Memory's page edits its title, date and About through the Memory form", async ({ page }) => {
  await page.goto("/app/journal/memories");
  await workLocally(page);
  await keep(page, "Old harbour", "2020-05-01");
  await page.locator("main ul > li > a").filter({ hasText: "Old harbour" }).click();
  const title = page.getByRole("textbox", { name: "Title" });
  await title.fill("New harbour");
  await title.blur();
  await expect(page.getByRole("button", { name: "Delete" })).toBeVisible();
  await expect(page.getByText("About", { exact: true })).toBeVisible();
  const titles = await inCore(page, async (core) => ((await core.documentsOf("memories_memory")) as { title: string }[]).map((m) => m.title), undefined);
  expect(titles).toContain("New harbour");
});

test("today's Day shows Remember with a seeded on-this-day Memory, and Another changes it", { tag: "@also-phone" }, async ({ page }) => {
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const [, mm, dd] = today.split("-");
  await seedJournal(page, {});
  await keep(page, "Long ago on this day", `${Number(today.slice(0, 4)) - 3}-${mm}-${dd}`);
  await keep(page, "Another year, another day", `${Number(today.slice(0, 4)) - 3}-${mm === "01" ? "02" : "01"}-15`);
  await keep(page, "Also this date", `${Number(today.slice(0, 4)) - 5}-${mm}-${dd}`);

  await openDay(page, today);
  await showDayLinks(page);
  const remember = page.getByRole("region", { name: "Memories" }).getByRole("group", { name: "Remember" });
  const first = await remember.getByRole("link").last().innerText();
  expect(["Long ago on this day", "Also this date"]).toContain(first);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await remember.getByRole("button", { name: "Another" }).click();
  await expect(remember.getByRole("link").last()).not.toHaveText(first);
});

test("a Memory's page shows what links to it, and its Delete is undone from the toast", async ({ page }) => {
  await page.goto("/app/journal/memories");
  await workLocally(page);
  await keep(page, "Old harbour", "2020-05-01");
  await page.locator("main ul > li > a").filter({ hasText: "Old harbour" }).click();
  await expect((await openMemoryMargin(page)).getByRole("heading", { name: /Backlinks/ })).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Delete" }).click();
  await expect(page).toHaveURL(/\/app\/journal\/memories$/);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.locator("main ul > li > a").filter({ hasText: "Old harbour" })).toHaveCount(1);
});

test("a Memory sharing its title says which it is, oldest first", async ({ page }) => {
  await page.goto("/app/journal/memories");
  await workLocally(page);
  await expect(page.getByRole("heading", { name: "Memories" })).toBeVisible();
  await keep(page, "Harbour", "2024-06-01");
  // A title is taken once per folder, so its namesake lives in another one.
  await keep(page, "harbour", "2020-05-01", "Memories/Trips");
  await keep(page, "Only once", "2021-05-01");
  const tiles = page.locator("main ul > li > a");

  await tiles.filter({ hasText: "harbour" }).first().click();
  await expect(page.getByText("2 of 2 with this title")).toBeVisible();

  await page.locator("main").getByRole("link", { name: "Memories" }).click();
  await tiles.filter({ hasText: "harbour" }).last().click();
  await expect(page.getByText("1 of 2 with this title")).toBeVisible();

  await page.locator("main").getByRole("link", { name: "Memories" }).click();
  await tiles.filter({ hasText: "Only once" }).click();
  await expect(page.getByRole("textbox", { name: "Title" })).toHaveValue("Only once");
  await expect(page.getByText(/with this title/)).toHaveCount(0);
});

/**
 * A Memory's page takes a Day's margin and foot (#932): its Links (what links
 * to it, names not linked) and its Day, as a column at the desk and the one
 * Sheet below it; its foot leads to its Day and the Memory before and after.
 */
// Before the layout seed's Memory (dated today), and one after it: the ends are these.
const MEMORIES = { "1990-03-01": "Spring walk", "1990-05-01": "Harbour lunch", "1990-09-01": "Autumn fair", "2999-01-01": "Far ahead" };

/** The margin of the page: the column at the desk, or the Sheet the Margin button opens below the desk's width. */
async function openMemoryMargin(page: Page) {
  const button = page.getByRole("button", { name: /^Margin/ });
  if (!(await button.isVisible())) return sidebar(page);
  await button.click();
  return page.getByRole("dialog", { name: "Margin" });
}

test("a Memory's margin holds what links to it and its Day, and its foot steps to its Day and the Memories either side", { tag: "@also-phone" }, async ({ page }) => {
  const ids = await seedJournal(page, { memories: MEMORIES, days: { "1991-01-01": "Thinking of [[Harbour lunch]] again." } });
  await page.goto(`/app/journal/memories/${ids["Harbour lunch"]}`);
  await workLocally(page);
  await expect(page.getByRole("textbox", { name: "Title" })).toHaveValue("Harbour lunch");

  const margin = await openMemoryMargin(page);
  await expect(margin.getByRole("heading", { name: /^Backlinks/ })).toBeVisible();
  await expect(margin.getByRole("button", { name: "1991-01-01" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  // Below the desk's width the Day is the Sheet's other tab.
  const tabs = margin.getByRole("combobox", { name: "Part of the margin" });
  if (await tabs.isVisible()) {
    await tabs.click();
    await page.getByRole("option", { name: "Day", exact: true }).click();
  }
  await margin.getByRole("link", { name: /^Day, / }).click();
  await expect(page).toHaveURL(/\/app\/journal\?d=1990-05-01$/);
  await expect(page.getByRole("dialog", { name: "Margin" })).toHaveCount(0);

  await page.goto(`/app/journal/memories/${ids["Harbour lunch"]}`);
  await workLocally(page);
  const foot = page.getByRole("navigation", { name: "Day and Memories before and after" });
  // The date is read whole, in the middle, however long the titles beside it.
  const day = foot.getByRole("link", { name: /^Day, / });
  await expect(day.getByText("Tue 1 May 1990")).toBeVisible();
  const { cut, off } = await day.evaluate((el) => {
    const row = el.closest("nav")!.getBoundingClientRect();
    const box = el.getBoundingClientRect();
    return { cut: [...el.querySelectorAll("span")].some((s) => s.scrollWidth > s.clientWidth), off: Math.abs(box.x + box.width / 2 - (row.x + row.width / 2)) };
  });
  expect(cut, "the date isn't cut").toBe(false);
  expect(off, "the date is in the middle").toBeLessThan(3);
  await foot.getByRole("link", { name: "Next Memory, Autumn fair" }).click();
  await expect(page.getByRole("textbox", { name: "Title" })).toHaveValue("Autumn fair");
  await foot.getByRole("link", { name: "Previous Memory, Harbour lunch" }).click();
  await foot.getByRole("link", { name: "Previous Memory, Spring walk" }).click();
  await expect(page.getByRole("textbox", { name: "Title" })).toHaveValue("Spring walk");
  // The oldest has none before it; the newest none after it.
  await expect(foot.getByRole("link", { name: /^Previous Memory/ })).toHaveCount(0);
  await expect(foot.getByRole("link", { name: /^Next Memory/ })).toHaveCount(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.goto(`/app/journal/memories/${ids["Far ahead"]}`);
  await workLocally(page);
  await expect(page.getByRole("textbox", { name: "Title" })).toHaveValue("Far ahead");
  await expect(foot.getByRole("link", { name: /^Previous Memory/ })).toHaveCount(1);
  await expect(foot.getByRole("link", { name: /^Next Memory/ })).toHaveCount(0);
});

test("stepping to another Memory from the foot opens it at its top", { tag: "@also-phone" }, async ({ page }) => {
  await seedJournal(page, {});
  const long = Array(80).fill("A line of words.").join("\n\n");
  const [first] = await inCore(
    page,
    async (core, body: string) => {
      const ids: string[] = [];
      for (const [title, date] of [["Spring walk", "1990-03-01"], ["Harbour lunch", "1990-05-01"]]) ids.push((await core.createDocument({ type: "memories_memory", title: title!, folder: "Memories", body, fields: { date, about: [] } })).id);
      return ids;
    },
    long,
  );
  await page.goto(`/app/journal/memories/${first}`);
  await workLocally(page);
  const title = page.getByRole("textbox", { name: "Title" });
  await expect(title).toHaveValue("Spring walk");
  await page.getByText("A line of words.").last().scrollIntoViewIfNeeded();
  await page.mouse.move(200, 300);
  await page.mouse.wheel(0, 1500);
  await expect(title).not.toBeInViewport();
  await page.getByRole("link", { name: "Next Memory, Harbour lunch" }).click();
  await expect(title).toHaveValue("Harbour lunch");
  await expect(title).toBeInViewport();
});

test("a Memory's margin hides and shows with its button and Ctrl+\\, the same choice as a Day's", async ({ page }) => {
  const ids = await seedJournal(page, { memories: MEMORIES });
  await page.goto(`/app/journal/memories/${ids["Harbour lunch"]}`);
  await workLocally(page);
  await expect(sidebar(page)).toBeVisible();
  await page.getByRole("button", { name: /^Hide margin/ }).click();
  await expect(sidebar(page)).toBeHidden();
  await page.keyboard.press("Control+\\");
  await expect(sidebar(page)).toBeVisible();
  await page.keyboard.press("Control+\\");
  await expect(sidebar(page)).toBeHidden();

  // Hidden beside a Memory, it is hidden beside a Day too.
  await openDay(page, "1990-05-01");
  await expect(page.getByRole("button", { name: /^Show margin/ })).toBeVisible();
  await expect(sidebar(page)).toBeHidden();
});

test("on a phone a Memory's back and Delete stay at the top and its Margin sits in the Phone dock, each a thumb's size", { tag: "@phone" }, async ({ page }) => {
  const ids = await seedJournal(page, { memories: MEMORIES });
  await page.goto(`/app/journal/memories/${ids["Harbour lunch"]}`);
  await workLocally(page);
  await expect(page.getByRole("textbox", { name: "Title" })).toHaveValue("Harbour lunch");
  await expect(page.locator("aside[aria-label='Journal']")).toHaveCount(0);
  const words = (await page.getByRole("textbox", { name: "Words" }).boundingBox())!;
  const size = async (control: Locator) => {
    const box = (await control.boundingBox())!;
    expect(Math.min(box.width, box.height), "each control is at least 44 px each way").toBeGreaterThanOrEqual(44);
    return box;
  };
  // The page's own header, a single thing's, stays at the top (ADR 0064); the Journal's own places are links named Memories too.
  const header = page.locator("header").filter({ has: page.getByRole("button", { name: "Delete" }) });
  for (const control of [header.getByRole("link", { name: "Memories", exact: true }), header.getByRole("button", { name: "Delete" })]) {
    expect((await size(control)).y, "the control sits at the top, above the page's words").toBeLessThan(words.y);
  }
  const dock = page.locator("[data-phone-dock-line]");
  await expect(dock.getByRole("button", { name: "Delete" })).toHaveCount(0);
  expect((await size(dock.getByRole("button", { name: /^Margin/ }))).y, "the Margin button sits in the dock, under the page's words").toBeGreaterThan(words.y);
});

test("a Memory that is gone says so and leads back to Memories", { tag: "@also-phone" }, async ({ page }) => {
  await seedJournal(page, {});
  await page.goto("/app/journal/memories/not-a-memory");
  await workLocally(page);
  await expect(page.getByText(/This memory isn.t here/)).toBeVisible();
  await page.getByRole("link", { name: "Back to Memories" }).click();
  await expect(page).toHaveURL(/\/app\/journal\/memories$/);
});

/** Today's date, and the same month and day `years` ago (a leap year's steps, so 29 February exists). */
function onThisDay(years: number) {
  const now = new Date();
  const mmdd = `${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  return { today: `${now.getFullYear()}-${mmdd}`, past: `${now.getFullYear() - (mmdd === "02-29" ? years * 4 : years)}-${mmdd}` };
}

test("the Memories place's Remember brings back the Memory today's Day does, and Another moves on", { tag: "@also-phone" }, async ({ page }) => {
  const { today, past } = onThisDay(3);
  await seedJournal(page, {});
  await page.goto("/app/journal/memories");
  await workLocally(page);
  const button = page.getByRole("button", { name: "Remember" });
  // Nothing from before today: nothing to bring back.
  await keep(page, "Just now", today);
  await expect(page.locator("main ul > li > a").filter({ hasText: "Just now" })).toHaveCount(1);
  await expect(button).toHaveCount(0);

  await keep(page, "Long ago on this day", past);
  await keep(page, "Also this date", onThisDay(5).past);
  // A month that isn't today's, whatever the day the test runs.
  await keep(page, "Some other day", `2001-${today.slice(5, 7) === "01" ? "02" : "01"}-15`);
  await button.click();
  const dialog = page.getByRole("dialog", { name: "Remember" });
  const title = dialog.getByRole("link").last();
  const first = await title.innerText();
  expect(["Long ago on this day", "Also this date"]).toContain(first);
  await expect(dialog.getByText(/years ago/)).toBeVisible();
  await dialog.getByRole("button", { name: "Another" }).click();
  await expect(title).not.toHaveText(first);
  expect(["Long ago on this day", "Also this date"]).toContain(await title.innerText());
  await title.click();
  await expect(page).toHaveURL(/\/app\/journal\/memories\/.+/);

  await openDay(page, today);
  await showDayLinks(page);
  await expect(page.getByRole("group", { name: "Remember" }).getByRole("link").last()).toHaveText(first);
});

test("on a phone Remember and Another are thumb-sized, Remember in the Phone dock", { tag: "@phone" }, async ({ page }) => {
  await page.goto("/app/journal/memories");
  await workLocally(page);
  await keep(page, "Long ago", "2001-01-15");
  await keep(page, "Longer ago", "2000-01-15");
  const button = page.locator("[data-phone-dock-line]").getByRole("button", { name: "Remember" });
  expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await button.click();
  const another = page.getByRole("dialog", { name: "Remember" }).getByRole("button", { name: "Another" });
  // Polled: the dialog zooms in, so its first boxes are a few percent small.
  await expect.poll(async () => (await another.boundingBox())!.height).toBeGreaterThanOrEqual(44);
});

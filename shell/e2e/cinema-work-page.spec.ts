import { expect, type Page } from "@playwright/test";
import { test } from "./support/test";
import { inCore } from "./support/core";
import { unfoldDaylog } from "./support/journal";
import { datePickerLabelled, dayFromToday, pickDate, pickInCalendar } from "./support/date-picker";

/**
 * The Cinema's Work page (ADR 0110): every film and series has a page of its
 * own. A Gallery tile opens it, and its Fields are edited in place there. A
 * Peek's way through to its page is library-work-page.spec.ts's.
 */

async function workLocally(page: Page) {
  const local = page.getByRole("button", { name: "Work locally" });
  await local.waitFor({ timeout: 3000 }).then(() => local.click(), () => {});
}

async function putMovie(page: Page, title: string) {
  await expect.poll(() => inCore(page, async (core, t: string) => !!core.documentType(t), "movie")).toBe(true);
  return inCore(page, async (core, t: string) => (await core.putDocument({ type: "movie", title: t, body: "", engagement: "UNSTARTED", addedOn: "2026-01-01" })).id as string, title);
}

const fieldOf = (page: Page, id: string, key: string) => inCore(page, async (core, a: { id: string; key: string }) => (await core.getDocument(a.id))![a.key], { id, key });

test("Cinema: a Gallery tile opens the work's page, where a Field edited in place persists", async ({ page }) => {
  await page.goto("/app/cinema");
  await workLocally(page);
  const title = `Stalker ${Date.now()}`;
  const id = await putMovie(page, title);

  await page.getByRole("textbox", { name: "Search films" }).fill(title);
  await page.getByRole("button", { name: `Open ${title}` }).first().click();
  await expect(page).toHaveURL(new RegExp(`/app/cinema/works/${id}$`));
  await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();

  await page.getByLabel("Reason").fill("A recommendation.");
  await expect.poll(() => fieldOf(page, id, "reason")).toBe("A recommendation.");

  // The guarded Shelf moves only through the Cinema's own transitions.
  await page.getByRole("button", { name: "Shelf" }).click();
  await page.getByRole("menuitem", { name: /^Start/ }).first().click();
  await expect.poll(() => fieldOf(page, id, "engagement")).toBe("IN_PROGRESS");
  // In progress, the film plays on its screen in place of the cover, the main button under it.
  await expect(page.locator("[data-work-player]").getByRole("button", { name: "Finish" })).toBeVisible();

  await page.reload();
  await expect(page.getByLabel("Reason")).toHaveValue("A recommendation.");
});

test("Cinema: a show finished today, corrected on its page to an earlier day, moves to that Day's Daylog (ADR 0142)", async ({ page }) => {
  await page.goto("/app/cinema");
  await workLocally(page);
  const title = `Severance ${Date.now()}`;
  const earlier = dayFromToday(-7);
  await expect.poll(() => inCore(page, async (core, t: string) => !!core.documentType(t), "series")).toBe(true);
  const id = await inCore(
    page,
    async (core, a: { title: string; started: string; day: string }) => {
      const today = core.todayStr();
      const work = await core.putDocument({ type: "series", title: a.title, body: "", engagement: "DONE", addedOn: a.started, startedOn: a.started, finishedOn: today });
      // The earlier Day, written, so its Daylog shows.
      if (!(await core.documentsOf("daily")).some((d: { title: string }) => d.title === a.day)) await core.createDocument({ type: "daily", title: a.day, body: "```daylog\n```\n" });
      return work.id as string;
    },
    { title, started: dayFromToday(-30), day: earlier },
  );

  await page.goto("/app/journal");
  await workLocally(page);
  await unfoldDaylog(page);
  await expect(page.getByRole("listitem").filter({ hasText: title })).toContainText("Watched");

  await page.goto(`/app/cinema/works/${id}`);
  await workLocally(page);
  const history = page.getByRole("region", { name: "History" });
  await pickDate(page, datePickerLabelled(history, "Finished"), earlier);
  await expect.poll(() => fieldOf(page, id, "finishedOn")).toBe(earlier);
  await expect.poll(() => fieldOf(page, id, "engagement")).toBe("DONE");

  await page.goto("/app/journal");
  await workLocally(page);
  await unfoldDaylog(page);
  await expect(page.getByRole("button", { name: "Previous day" })).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: title })).toHaveCount(0);
  await page.goto(`/app/journal?d=${earlier}`);
  await workLocally(page);
  await unfoldDaylog(page);
  await expect(page.getByRole("listitem").filter({ hasText: title })).toContainText("Watched");
});

test("Cinema: a film finished from its tile is put on an earlier Day through the toast's Another day (ADR 0142)", { tag: "@also-phone" }, async ({ page }) => {
  await page.goto("/app/cinema");
  await workLocally(page);
  const title = `Solaris ${Date.now()}`;
  const earlier = dayFromToday(-7);
  await expect.poll(() => inCore(page, async (core, t: string) => !!core.documentType(t), "movie")).toBe(true);
  const id = await inCore(
    page,
    async (core, a: { title: string; started: string; day: string }) => {
      const work = await core.putDocument({ type: "movie", title: a.title, body: "", engagement: "IN_PROGRESS", addedOn: a.started, startedOn: a.started });
      // The earlier Day, written, so its Daylog shows.
      if (!(await core.documentsOf("daily")).some((d: { title: string }) => d.title === a.day)) await core.createDocument({ type: "daily", title: a.day, body: "```daylog\n```\n" });
      return work.id as string;
    },
    { title, started: dayFromToday(-30), day: earlier },
  );

  await page.getByRole("textbox", { name: "Search films" }).fill(title);
  await page.getByRole("button", { name: "Mark watched", exact: true }).click();
  await expect.poll(() => fieldOf(page, id, "engagement")).toBe("DONE");

  await page.getByRole("button", { name: "Another day" }).click();
  const dialog = page.getByRole("dialog", { name: "Another day" });
  await expect(dialog).toContainText(title);
  // The dialog fits the phone: nothing scrolls sideways.
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  await pickInCalendar(dialog.locator('[data-slot="calendar"]'), earlier);
  await expect(dialog).toBeHidden();
  await expect.poll(() => fieldOf(page, id, "finishedOn")).toBe(earlier);

  await page.goto("/app/journal");
  await workLocally(page);
  await unfoldDaylog(page);
  await expect(page.getByRole("button", { name: "Previous day" })).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: title })).toHaveCount(0);
  await page.goto(`/app/journal?d=${earlier}`);
  await workLocally(page);
  await unfoldDaylog(page);
  await expect(page.getByRole("listitem").filter({ hasText: title })).toContainText("Watched");
});

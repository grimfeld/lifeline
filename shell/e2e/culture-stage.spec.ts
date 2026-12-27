import { expect, type Page } from "@playwright/test";
import { test } from "./support/test";
import { inCore } from "./support/core";
import { datePickerLabelled, dayFromToday, pickDate } from "./support/date-picker";

/**
 * Culture's stage (ADR 0140): Now opens on one work in progress, its main
 * button reads the next Part (as "+1" does), the strip switches works, and a
 * work without Parts finishes from it (a game with Undo in the toast). Folded, and on the work last chosen,
 * it reopens so after a reload. Finishing a book from it opens the finish
 * sheet, which moves the finish to another day, and Not done yet undoes the finish. Labels, order and every medium's act
 * are unit tests (`@lifeline/parts` stage.test.ts, each App's stage.test.tsx).
 */

async function workLocally(page: Page) {
  const local = page.getByRole("button", { name: "Work locally" });
  await local.waitFor({ timeout: 3000 }).then(() => local.click(), () => {});
}

/** A work in progress, started on `startedOn` — far ahead of the seeded ones, so it leads the strip. */
async function putInProgress(page: Page, type: string, title: string, fields: Record<string, unknown>) {
  await expect.poll(() => inCore(page, async (core, t: string) => !!core.documentType(t), type)).toBe(true);
  return inCore(
    page,
    async (core, a: { type: string; title: string; fields: Record<string, unknown> }) =>
      (await core.putDocument({ type: a.type, title: a.title, body: "", engagement: "IN_PROGRESS", acquisition: "OWNED", addedOn: "2026-01-01", ...a.fields })).id as string,
    { type, title, fields },
  );
}

const fieldOf = (page: Page, id: string, key: string) => inCore(page, async (core, a: { id: string; key: string }) => (await core.getDocument(a.id))![a.key], { id, key });
const partsRead = (page: Page, id: string) =>
  inCore(page, async (core, workId: string) => (await core.documentsWhere<import("@lifeline/parts").Part>("library_part", "work", workId)).filter((p) => p.readOn).map((p) => p.number), id);

test("Now: the stage reads the next Part, switches work from the strip, and finishes a game", async ({ page }) => {
  await page.goto("/module/culture");
  await workLocally(page);
  const manga = `Vinland Saga ${Date.now()}`;
  const game = `Hades ${Date.now()}`;
  const mangaId = await putInProgress(page, "manga", manga, { authors: [], startedOn: "2099-01-02", partsTracked: true, size: 18, caughtUpPart: 11 });
  const gameId = await putInProgress(page, "game", game, { creator: "Supergiant Games", startedOn: "2099-01-01" });

  const stage = page.getByRole("region", { name: "In progress" });
  await expect(stage.getByRole("heading", { level: 2, name: manga, exact: true })).toBeVisible();
  await expect(stage).toContainText("11 of 18 chapters");

  await stage.getByRole("button", { name: "Read Chapter 12", exact: true }).click();
  await expect(stage.getByRole("button", { name: "Read Chapter 13", exact: true })).toBeVisible();
  await expect(stage).toContainText("12 of 18 chapters");
  await expect.poll(() => partsRead(page, mangaId)).toEqual([12]);

  const strip = stage.getByRole("group", { name: "Works in progress" });
  await strip.getByRole("button", { name: `${game}, playing`, exact: true }).click();
  await expect(strip.getByRole("button", { name: `${game}, playing`, exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(stage.getByRole("heading", { level: 2, name: game, exact: true })).toBeVisible();
  await stage.getByRole("button", { name: "Finish", exact: true }).click();
  await expect.poll(() => fieldOf(page, gameId, "engagement")).toBe("DONE");
  await expect(strip.getByRole("button", { name: `${game}, playing`, exact: true })).toHaveCount(0);

  // No finish sheet for a game: its toast's Undo puts it back to Playing, with its started day.
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect.poll(() => fieldOf(page, gameId, "engagement")).toBe("IN_PROGRESS");
  expect(await fieldOf(page, gameId, "startedOn")).toBe("2099-01-01");
  await expect(stage.getByRole("heading", { level: 2, name: game, exact: true })).toBeVisible();
});

test("Now: finishing a book from the stage opens the finish sheet, and Not done yet undoes it", async ({ page }) => {
  await page.goto("/module/culture");
  await workLocally(page);
  const first = `Middlemarch ${Date.now()}`;
  const second = `Emma ${Date.now()}`;
  const firstId = await putInProgress(page, "book", first, { authors: [], startedOn: "2099-03-02", slot: 0 });
  const secondId = await putInProgress(page, "book", second, { authors: [], startedOn: "2099-03-01", slot: 0 });

  const stage = page.getByRole("region", { name: "In progress" });
  await expect(stage.getByRole("heading", { level: 2, name: first, exact: true })).toBeVisible();
  await stage.getByRole("button", { name: "Finish", exact: true }).click();
  const sheet = page.getByRole("dialog", { name: first });
  await expect(datePickerLabelled(sheet, "Read")).toBeVisible();
  await expect.poll(() => fieldOf(page, firstId, "engagement")).toBe("DONE");
  await sheet.getByRole("radio", { name: "4 stars" }).click();
  await expect.poll(() => fieldOf(page, firstId, "rating")).toBe(4);
  // The stage holds the finished book until its sheet closes (hidden from the tree behind the modal sheet), then moves on.
  await expect(page.locator('section[aria-label="In progress"] h2').filter({ hasText: first })).toBeAttached();
  await sheet.getByRole("button", { name: "Close", exact: true }).click();
  await expect(stage.getByRole("heading", { level: 2, name: second, exact: true })).toBeVisible();

  await stage.getByRole("button", { name: "Finish", exact: true }).click();
  await expect.poll(() => fieldOf(page, secondId, "engagement")).toBe("DONE");
  await page.getByRole("dialog", { name: second }).getByRole("button", { name: "Not done yet", exact: true }).click();
  await expect.poll(() => fieldOf(page, secondId, "engagement")).toBe("IN_PROGRESS");
  expect(await fieldOf(page, secondId, "startedOn")).toBe("2099-03-01");
  await expect(stage.getByRole("heading", { level: 2, name: second, exact: true })).toBeVisible();
});

test("Now: the finish sheet moves a film's finish to another day", { tag: "@also-phone" }, async ({ page, isMobile }) => {
  await page.goto("/module/culture");
  await workLocally(page);
  const film = `Heat ${Date.now()}`;
  const earlier = dayFromToday(-7);
  // Started a month ago, so last week is a day it may have been watched on.
  const id = await putInProgress(page, "movie", film, { creator: "Michael Mann", startedOn: dayFromToday(-30) });

  const stage = page.getByRole("region", { name: "In progress" });
  await stage.getByRole("group", { name: "Works in progress" }).getByRole("button", { name: `${film}, watching`, exact: true }).click();
  await expect(stage.getByRole("heading", { level: 2, name: film, exact: true })).toBeVisible();
  await (isMobile ? page.locator("[data-phone-dock-line]") : stage).getByRole("button", { name: "Finish", exact: true }).click();
  await expect.poll(() => fieldOf(page, id, "finishedOn")).toBe(dayFromToday(0));

  const sheet = page.getByRole("dialog", { name: film });
  await pickDate(page, datePickerLabelled(sheet, "Watched"), earlier);
  await expect.poll(() => fieldOf(page, id, "finishedOn")).toBe(earlier);
  expect(await fieldOf(page, id, "engagement")).toBe("DONE");
  // The sheet fits the phone: nothing scrolls sideways.
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  await sheet.getByRole("button", { name: "Close", exact: true }).click();
  await expect(sheet).toHaveCount(0);
});

test("Now: on a phone the main button sits in the Phone dock beside Edit", { tag: "@also-phone" }, async ({ page, isMobile }) => {
  await page.goto("/module/culture");
  await workLocally(page);
  const manga = `Blame ${Date.now()}`;
  const id = await putInProgress(page, "manga", manga, { authors: [], startedOn: "2099-01-03", partsTracked: true, size: 0, caughtUpPart: 4 });
  const stage = page.getByRole("region", { name: "In progress" });
  await expect(stage.getByRole("heading", { level: 2, name: manga, exact: true })).toBeVisible();

  const dock = page.locator("[data-phone-dock-line]");
  const main = (isMobile ? dock : stage).getByRole("button", { name: "Read Chapter 5", exact: true });
  await expect(main).toBeVisible();
  if (isMobile) await expect(dock.getByRole("button", { name: "Edit", exact: true })).toBeVisible();
  await main.click();
  await expect.poll(() => partsRead(page, id)).toEqual([5]);
});

test("Now: the stage stays folded, on the work last chosen, after a reload", async ({ page }) => {
  await page.goto("/module/culture");
  await workLocally(page);
  const first = `Berserk ${Date.now()}`;
  const second = `Celeste ${Date.now()}`;
  await putInProgress(page, "manga", first, { authors: [], startedOn: "2099-02-02", partsTracked: true, size: 40, caughtUpPart: 3 });
  await putInProgress(page, "game", second, { creator: "Maddy Makes Games", startedOn: "2099-02-01" });

  const stage = page.getByRole("region", { name: "In progress" });
  await expect(stage.getByRole("heading", { level: 2, name: first, exact: true })).toBeVisible();
  await stage.getByRole("group", { name: "Works in progress" }).getByRole("button", { name: `${second}, playing`, exact: true }).click();
  await stage.getByRole("button", { name: "Fold the player away" }).click();
  await expect(stage.getByRole("button", { name: "Open the player" })).toBeVisible();

  await page.reload();
  await workLocally(page);
  await expect(stage.getByRole("heading", { level: 2, name: second, exact: true })).toBeVisible();
  await expect(stage.getByRole("button", { name: "Open the player" })).toBeVisible();
  await stage.getByRole("button", { name: "Open the player" }).click();
  await expect(stage.getByRole("button", { name: "Fold the player away" })).toBeVisible();
});

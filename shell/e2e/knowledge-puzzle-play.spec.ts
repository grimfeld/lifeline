import { expect, type Page } from "@playwright/test";
import { test } from "./support/test";
import { inCore } from "./support/core";

/**
 * Into a Puzzle and out of it (ADR 0106): the Today's Puzzles Card's Play
 * opens today's Puzzle itself, and "Practise now" practises what it drew.
 */

async function workLocally(page: Page) {
  const local = page.getByRole("button", { name: "Work locally" });
  await local.waitFor({ timeout: 3000 }).then(() => local.click(), () => {});
}

/** A Topic with "palabra" met reversed (a Wordle-like draws it) and "mar", never met. */
async function topicWithPuzzle(page: Page, name: string): Promise<string> {
  await page.goto("/module/languages");
  await workLocally(page);
  return inCore(
    page,
    async (core, name: string) => {
      const t = await core.putDocument({ type: "language", title: name, name, newCap: 10, archived: false, tallies: [], tags: [] });
      const at = new Date(Date.now() - 3 * 86_400_000).toISOString();
      const word = (term: string, meaning: string) => core.putDocument({ type: "language_word", languageId: t.id, term, meaning, notes: "", origin: "", originId: "", paused: false, addedAt: at, tags: [] });
      const w = await word("palabra", "a unit of speech");
      await word("mar", "sea");
      await core.putDocument({ type: "language_recall", title: "", languageId: t.id, itemId: w.id, slot: "reverse", grade: "pass", at, tags: [] });
      return t.id;
    },
    name,
  );
}

test("the Today's Puzzles Card's Play opens today's Puzzle", async ({ page }) => {
  const name = `Card topic ${Date.now()}`;
  await topicWithPuzzle(page, name);
  const screenId = `e2epuzzles${Date.now()}`;
  await inCore(
    page,
    async (core, id: string) => core.put("screens", { id, name: "Puzzles", layout: [{ instanceId: "p", cardId: "languages.puzzles", settings: {}, x: 0, y: 0, w: 4, h: 4 }], sort: 0, workspace: core.currentWorkspaceId() } as never),
    screenId,
  );
  await page.goto(`/screen/${screenId}`);
  await workLocally(page);
  await page.getByRole("listitem").filter({ hasText: name }).getByRole("button", { name: "Play" }).click();
  await expect(page.getByLabel("Guess 1 of 6")).toBeVisible();
  await expect(page).toHaveURL(/puzzle=/);
  // Close goes back to the screen the Card is on.
  await page.getByRole("button", { name: "Close puzzle" }).click();
  await expect(page).toHaveURL(new RegExp(`/screen/${screenId}`));
  await expect(page.getByRole("listitem").filter({ hasText: name }).getByRole("button", { name: "Resume" })).toBeVisible();
});

test("Practise now practises what the Puzzle drew", async ({ page }) => {
  const name = `Practise topic ${Date.now()}`;
  const id = await topicWithPuzzle(page, name);
  await page.goto(`/module/languages/topics/${id}/puzzles`);
  await workLocally(page);
  const row = page.getByText(name, { exact: true }).locator("xpath=ancestor::div[contains(@class,'rounded-lg')]");
  await row.getByRole("button", { name: "Play", exact: true }).click();
  await page.getByRole("button", { name: "Give up" }).click();
  await page.getByRole("button", { name: "Practise now" }).click();
  // palabra's forward Prompt is new; mar's two would make three.
  await expect(page.getByText(new RegExp(`${name} · Wordle-like · \\d+ due · 1 new`))).toBeVisible();
});

/** The Module's own link to its Topics: in its sidebar on the desk, its tabs in the Phone dock on a phone. */
const moduleNav = (page: Page) => page.locator('a[href="/module/languages/topics"]');
const shownModuleNav = (page: Page) => moduleNav(page).filter({ visible: true });

test("a Puzzle opened from Today plays in focus mode, and Close returns to Today", async ({ page }) => {
  const name = `Focus puzzle ${Date.now()}`;
  await topicWithPuzzle(page, name);
  await expect(shownModuleNav(page)).toBeVisible();

  await page.getByRole("region", { name: "Today's Puzzles" }).getByRole("button", { name: new RegExp(`${name} · Wordle-like`) }).click();
  await expect(page.getByLabel("Guess 1 of 6")).toBeVisible();
  // No Module chrome: its navigation steps aside.
  await expect(shownModuleNav(page)).toHaveCount(0);

  // A guess plays as before, and Give up ends it on the end screen.
  await page.getByLabel("Guess 1 of 6").fill("palomas");
  await page.getByLabel("Guess 1 of 6").press("Enter");
  await expect(page.getByLabel("Guess 2 of 6")).toBeVisible();
  await page.getByRole("button", { name: "Give up" }).click();
  await expect(page.getByRole("button", { name: "Practise now" })).toBeVisible();

  await page.getByRole("button", { name: "Close puzzle" }).click();
  await expect(page.getByRole("region", { name: "Today's Puzzles" })).toBeVisible();
  await expect(page).not.toHaveURL(/puzzle=/);
  await expect(shownModuleNav(page)).toBeVisible();
});

test("a Puzzle opened from the Topic's Puzzles plays in focus mode, and Close returns to the list", async ({ page }) => {
  const name = `List puzzle ${Date.now()}`;
  const id = await topicWithPuzzle(page, name);
  await page.goto(`/module/languages/topics/${id}/puzzles`);
  await workLocally(page);
  const row = page.getByText(name, { exact: true }).locator("xpath=ancestor::div[contains(@class,'rounded-lg')]");
  await row.getByRole("button", { name: "Play", exact: true }).click();
  await expect(page.getByLabel("Guess 1 of 6")).toBeVisible();
  await expect(page).toHaveURL(/puzzle=/);
  await expect(shownModuleNav(page)).toHaveCount(0);

  await page.getByRole("button", { name: "Close puzzle" }).click();
  await expect(page).not.toHaveURL(/puzzle=/);
  await expect(row).toBeVisible();
  await expect(shownModuleNav(page).first()).toBeVisible();
});

test("on a phone the Puzzle's keyboard sits within thumb reach above the Phone bar", { tag: "@phone" }, async ({ page }) => {
  const name = `Thumb puzzle ${Date.now()}`;
  await topicWithPuzzle(page, name);

  await page.getByRole("region", { name: "Today's Puzzles" }).getByRole("button", { name: new RegExp(`${name} · Wordle-like`) }).click();
  await expect(page.getByLabel("Guess 1 of 6")).toBeVisible();
  await expect(shownModuleNav(page)).toHaveCount(0);

  const bar = (await page.getByRole("button", { name: "Capture" }).boundingBox())!;
  const keys = (await page.getByRole("group", { name: "Letters" }).boundingBox())!;
  const give = (await page.getByRole("button", { name: "Give up" }).boundingBox())!;
  // The keyboard and the buttons end right above the Phone bar, the keyboard low on the screen.
  expect(give.y + give.height).toBeLessThanOrEqual(bar.y);
  expect(bar.y - (give.y + give.height)).toBeLessThan(80);
  expect(keys.y + keys.height).toBeLessThanOrEqual(give.y);
  expect(bar.y - (keys.y + keys.height)).toBeLessThan(160);
});

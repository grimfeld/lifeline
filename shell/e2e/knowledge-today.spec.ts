import { expect, type Page } from "@playwright/test";
import { test } from "./support/test";
import { inCore } from "./support/core";

/** Knowledge's Today (#751, variant B): the strip, a tile per Topic into its page, and the practices it starts. */

async function workLocally(page: Page) {
  const local = page.getByRole("button", { name: "Work locally" });
  await local.waitFor({ timeout: 3000 }).then(() => local.click(), () => {});
}

/** A Topic with two new Words, made where the page reads it. */
async function topicWithWords(page: Page, name: string): Promise<string> {
  return inCore(
    page,
    async (core, name: string) => {
      const t = await core.putDocument({ type: "language", title: name, name, newCap: 10, archived: false, tallies: [], folder: "", tags: [] });
      for (const [term, meaning] of [["treno", "train"], ["stazione", "station"]]) {
        await core.putDocument({ type: "language_word", title: term, languageId: t.id, term, meaning, notes: "", origin: "", originId: "", paused: false, addedAt: new Date().toISOString(), tags: [] });
      }
      return t.id as string;
    },
    name,
  );
}

test("New topic on Today opens the new Topic's page, its tile leads back to it, and each section is reachable", async ({ page }) => {
  const topic = `Today topic ${Date.now()}`;
  await page.goto("/module/languages");
  await workLocally(page);

  await page.getByRole("button", { name: "New topic", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Name").fill(topic);
  await dialog.getByRole("button", { name: "Create" }).click();
  await expect(page.getByRole("heading", { name: topic, exact: true })).toBeVisible();
  const topicPage = page.url();

  // Back on Today, the Topic's tile (nothing kept yet) opens its page.
  await page.goto("/module/languages");
  await workLocally(page);
  await page.getByRole("link", { name: topic, exact: true }).click();
  await expect(page).toHaveURL(topicPage);

  for (const [tab, path] of [
    ["Kept", "/kept"],
    ["Decks", "/decks"],
    ["Puzzles", "/puzzles"],
    ["Settings", "/settings"],
    ["Practice", ""],
  ] as const) {
    await page.getByRole("tab", { name: new RegExp(`^${tab}`) }).click();
    await expect(page).toHaveURL(`${topicPage}${path}`);
    await expect(page.getByRole("tabpanel")).toBeVisible();
  }
});

test("a tile's Practise practises its Topic, and Practise everything everything", { tag: "@also-phone" }, async ({ page }) => {
  const topic = `Practise topic ${Date.now()}`;
  await page.goto("/module/languages");
  await workLocally(page);
  await topicWithWords(page, topic);

  const strip = page.getByRole("region", { name: "To practise today" });
  await expect(strip.getByText(/to practise today/)).toBeVisible();

  await page.getByRole("button", { name: `Practise ${topic}`, exact: true }).click();
  await expect(page).toHaveURL(/\?practice=topic%3A/);
  await expect(page.getByText(`${topic} · 0 due · 4 new`)).toBeVisible();
  await page.getByRole("button", { name: "Stop" }).click();

  await strip.getByRole("button", { name: "Practise everything" }).click();
  await expect(page).toHaveURL(/\?practice=all$/);
  await expect(page.getByText(/^Everything · \d+ due · \d+ new$/)).toBeVisible();
});

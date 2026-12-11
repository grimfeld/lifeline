import { expect, type Page } from "@playwright/test";
import { test } from "./support/test";
import { inCore } from "./support/core";

/**
 * A Knowledge Topic page (#751, #755): its **Settings** section, where the
 * Topic dialog's edit mode went; an empty Topic's Practice offering the three
 * add actions; and, on a phone, the Phone dock — Today · Topics, and above
 * them the section select with the section's main action.
 */

async function workLocally(page: Page) {
  const local = page.getByRole("button", { name: "Work locally" });
  await local.waitFor({ timeout: 3000 }).then(() => local.click(), () => {});
}

/** A Topic made in the store, with one Word when `withWord`; its id. */
async function topicNamed(page: Page, name: string, withWord = false): Promise<string> {
  return inCore(
    page,
    async (core, a: { name: string; withWord: boolean }) => {
      const t = await core.putDocument({ type: "language", title: a.name, name: a.name, newCap: 10, archived: false, tallies: [], tags: [] });
      if (a.withWord) await core.putDocument({ type: "language_word", title: "gato", languageId: t.id, term: "gato", meaning: "cat", notes: "", origin: "", originId: "", paused: false, addedAt: new Date().toISOString(), tags: [] });
      return t.id as string;
    },
    { name, withWord },
  );
}

const topicDoc = (page: Page, id: string) => inCore(page, async (core, i: string) => (await core.documentsOf("language")).find((d) => d.id === i) as Record<string, unknown> | undefined, id);

test("a Topic's Settings section renames it, sets its new per day and ñ, and archives it", async ({ page }) => {
  const stamp = Date.now();
  await page.goto("/module/languages");
  await workLocally(page);
  const id = await topicNamed(page, `Settings ${stamp}`, true);
  await page.goto(`/module/languages/topics/${id}`);
  await workLocally(page);

  await page.getByRole("tab", { name: "Settings" }).click();
  await expect(page).toHaveURL(new RegExp(`/topics/${id}/settings$`));
  await page.getByLabel("Name").fill(`Renamed ${stamp}`);
  await page.getByLabel("New per day").fill("4");
  await page.getByRole("checkbox", { name: "ñ is its own letter" }).check();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("heading", { name: `Renamed ${stamp}` })).toBeVisible();
  await expect.poll(async () => (await topicDoc(page, id))?.newCap).toBe(4);
  expect((await topicDoc(page, id))?.enyeOwn).toBe(true);

  // It holds a Word: archived, never deleted.
  await expect(page.getByRole("button", { name: "Delete topic" })).toHaveCount(0);
  await page.getByRole("button", { name: "Archive" }).click();
  await expect(page.getByText("Archived: out of practice, everything kept.")).toBeVisible();
  await expect.poll(async () => (await topicDoc(page, id))?.archived).toBe(true);

  // Out of practice: its Practice offers nothing to practise or add until it is brought back.
  await page.getByRole("tab", { name: "Practice" }).click();
  await expect(page.getByText("Archived: out of practice, everything kept.")).toBeVisible();
  await expect(page.getByRole("button", { name: `Practise Renamed ${stamp}` })).toHaveCount(0);
  await page.getByRole("button", { name: "Bring back" }).click();
  await expect(page.getByRole("button", { name: `Practise Renamed ${stamp}` })).toBeVisible();
});

test("an empty Topic is deleted from its Settings section and lands on Topics", async ({ page }) => {
  const name = `Empty ${Date.now()}`;
  await page.goto("/module/languages");
  await workLocally(page);
  const id = await topicNamed(page, name);
  await page.goto(`/module/languages/topics/${id}/settings`);
  await workLocally(page);

  await expect(page.getByRole("button", { name: "Archive" })).toHaveCount(0);
  await page.getByRole("button", { name: "Delete topic" }).click();
  await expect(page).toHaveURL(/\/module\/languages\/topics$/);
  await expect(page.getByRole("link", { name })).toHaveCount(0);
  await expect.poll(async () => topicDoc(page, id)).toBeUndefined();

  // Undo brings it back, and its Settings with it.
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page).toHaveURL(new RegExp(`/topics/${id}/settings$`));
  await expect(page.getByRole("heading", { name })).toBeVisible();
  await expect.poll(async () => (await topicDoc(page, id))?.name).toBe(name);
});

test("an old link to the Words tab lands on the last opened Topic's Kept section", async ({ page }) => {
  const name = `Old link ${Date.now()}`;
  await page.goto("/module/languages");
  await workLocally(page);
  const id = await topicNamed(page, name, true);
  await page.goto(`/module/languages/topics/${id}`);
  await workLocally(page);
  await expect(page.getByRole("heading", { name })).toBeVisible();

  await page.goto("/app/languages?tab=words");
  await expect(page).toHaveURL(new RegExp(`/module/languages/topics/${id}/kept$`));
  await workLocally(page);
  await expect(page.getByRole("tab", { name: /^Kept/, selected: true })).toBeVisible();
});

test("an empty Topic's Practice offers Add word, Add sentence and Keep a fact", async ({ page }) => {
  const name = `Bare ${Date.now()}`;
  await page.goto("/module/languages");
  await workLocally(page);
  const id = await topicNamed(page, name);
  await page.goto(`/module/languages/topics/${id}`);
  await workLocally(page);

  await expect(page.getByRole("button", { name: "Add sentence" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Keep a fact" })).toBeVisible();
  await page.getByRole("button", { name: "Add word" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Word", { exact: true }).fill("perro");
  await dialog.getByLabel("Meaning").fill("dog");
  // The first Word kept leaves the dialog open for the next.
  await dialog.getByRole("button", { name: "Save & add another" }).click();
  await expect(dialog.getByLabel("Word", { exact: true })).toHaveValue("");
  await dialog.getByLabel("Word", { exact: true }).fill("gato");
  await dialog.getByLabel("Meaning").fill("cat");
  await dialog.getByRole("button", { name: "Add", exact: true }).click();
  await expect(dialog).toBeHidden();
  // Kept in this Topic: Practice now offers to practise it.
  await expect(page.getByRole("button", { name: `Practise ${name}` })).toBeEnabled();
});

test("on a phone, the dock holds Today · Topics, and on a Topic page its section select and main action", { tag: "@phone" }, async ({ page }) => {
  const name = `Dock ${Date.now()}`;
  await page.goto("/module/languages");
  await workLocally(page);
  const id = await topicNamed(page, name, true);
  await page.goto(`/module/languages/topics/${id}`);
  await workLocally(page);

  const line = page.locator("[data-phone-dock-line]");
  const tabs = page.locator("[data-phone-dock-line] + div");
  await expect(tabs.getByRole("link", { name: "Today" })).toBeVisible();
  await expect(tabs.getByRole("link", { name: "Topics" })).toBeVisible();

  // Practice: the section select and Practise.
  const view = line.getByRole("combobox", { name: "View" });
  await expect(view).toBeVisible();
  await expect(line.getByRole("button", { name: `Practise ${name}` })).toBeVisible();

  // Kept: its search and Filters take the line, beside the select.
  await view.click();
  await page.getByRole("option", { name: /^Kept/ }).click();
  await expect(page).toHaveURL(new RegExp(`/topics/${id}/kept$`));
  await expect(line.getByRole("textbox", { name: "Search words" })).toBeVisible();
  await expect(line.getByRole("button", { name: "Filters" })).toBeVisible();
  await expect(line.getByRole("button", { name: `Practise ${name}` })).toHaveCount(0);

  // Settings: Save is its main action.
  await line.getByRole("combobox", { name: "View" }).click();
  await page.getByRole("option", { name: "Settings" }).click();
  await expect(line.getByRole("button", { name: "Save" })).toBeVisible();
  await expect(line.getByRole("textbox", { name: "Search words" })).toHaveCount(0);
});

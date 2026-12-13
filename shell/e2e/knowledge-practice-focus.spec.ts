import { expect, type Page } from "@playwright/test";
import { test } from "./support/test";
import { inCore } from "./support/core";

/** Knowledge's practice in focus mode (#752, #757): no Module chrome, a strip of progress, Pass/Fail under the thumb on a phone. */

async function workLocally(page: Page) {
  const local = page.getByRole("button", { name: "Work locally" });
  await local.waitFor({ timeout: 3000 }).then(() => local.click(), () => {});
}

/** The Module's own link to its Topics: in its sidebar on the desk, its tabs in the Phone dock on a phone. */
const moduleNav = (page: Page) => page.locator('a[href="/module/languages/topics"]');
const shownModuleNav = (page: Page) => moduleNav(page).filter({ visible: true });

/** A Topic with two new Words (four Prompts), made where the page reads it. */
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

test("a practice plays in focus mode: the strip counts it overall and per Topic, and Stop brings the Module back", async ({ page }) => {
  const topic = `Focus topic ${Date.now()}`;
  await page.goto("/module/languages");
  await workLocally(page);
  await topicWithWords(page, topic);
  await expect(shownModuleNav(page)).toBeVisible();

  await page.getByRole("button", { name: `Practise ${topic}`, exact: true }).click();
  const strip = page.getByRole("region", { name: "This practice" });
  await expect(strip.getByText("0 / 4")).toBeVisible();
  // No Module chrome: its navigation steps aside.
  await expect(moduleNav(page)).toHaveCount(0);

  await page.getByRole("button", { name: "Show answer" }).click();
  await page.getByRole("button", { name: "Pass" }).click();
  await expect(strip.getByText("1 / 4")).toBeVisible();
  await expect(strip.getByRole("listitem").filter({ hasText: topic })).toContainText("1 of 4");
  await expect(strip.getByText("This practice: 1 passed · 0 failed")).toBeVisible();

  await strip.getByRole("button", { name: "Stop" }).click();
  await expect(page.getByRole("region", { name: "To practise today" })).toBeVisible();
  await expect(shownModuleNav(page)).toBeVisible();
});

test("on a phone the strip folds to one line on top, and Pass/Fail sit at the foot above the Phone bar", { tag: "@phone" }, async ({ page }) => {
  const topic = `Focus phone ${Date.now()}`;
  await page.goto("/module/languages");
  await workLocally(page);
  await topicWithWords(page, topic);

  await page.getByRole("button", { name: `Practise ${topic}`, exact: true }).click();
  const strip = page.getByRole("region", { name: "This practice" });
  await expect(strip.getByText("0 / 4")).toBeVisible();
  // Folded: Stop, the bar and the count on one line, at the top; no Module tabs in the Phone dock.
  await expect(strip.getByRole("button", { name: "Stop" })).toBeVisible();
  await expect(strip.getByRole("progressbar")).toBeVisible();
  const line = (await strip.boundingBox())!;
  expect(line.y).toBeLessThan(80);
  expect(line.height).toBeLessThan(60);
  await expect(moduleNav(page)).toHaveCount(0);

  await page.getByRole("button", { name: "Show answer" }).click();
  const pass = page.getByRole("button", { name: "Pass" });
  await expect(pass).toBeVisible();
  // Under the thumb: Pass/Fail end right above the Phone bar.
  const bar = (await page.getByRole("button", { name: "Capture" }).boundingBox())!;
  const passBox = (await pass.boundingBox())!;
  const failBox = (await page.getByRole("button", { name: "Fail" }).boundingBox())!;
  expect(passBox.y + passBox.height).toBeLessThanOrEqual(bar.y);
  expect(bar.y - (passBox.y + passBox.height)).toBeLessThan(80);
  expect(failBox.y).toBe(passBox.y);

  await pass.click();
  await expect(strip.getByText("1 / 4")).toBeVisible();
});

test("a practice that runs out ends on a summary of it, and Done goes back to Today", async ({ page }) => {
  const topic = `Focus summary ${Date.now()}`;
  await page.goto("/module/languages");
  await workLocally(page);
  await topicWithWords(page, topic);

  await page.getByRole("button", { name: `Practise ${topic}`, exact: true }).click();
  const strip = page.getByRole("region", { name: "This practice" });
  for (let i = 1; i <= 4; i++) {
    await page.getByRole("button", { name: "Show answer" }).click();
    await page.getByRole("button", { name: "Pass" }).click();
    await expect(strip.getByText(`${i} / 4`)).toBeVisible();
  }

  // The summary takes the focus from the grade buttons it replaces.
  await expect(page.getByRole("heading", { name: "Practice done · 4 passed, 0 failed" })).toBeFocused();
  await expect(page.getByRole("list", { name: "Results by topic", exact: true })).toContainText(`${topic}4 passed, 0 failed`);
  await expect(page.getByText(/^Next due .+ \(4\)$/)).toBeVisible();
  // Nothing is left to practise today.
  await expect(page.getByRole("button", { name: "Practise more" })).toHaveCount(0);

  await page.getByRole("button", { name: "Done" }).click();
  await expect(page.getByRole("region", { name: "To practise today" })).toBeVisible();
  await expect(shownModuleNav(page)).toBeVisible();
});

test("Undo of the last grade brings its Prompt back from the summary, the strip counting it again", async ({ page }) => {
  const topic = `Focus undo ${Date.now()}`;
  await page.goto("/module/languages");
  await workLocally(page);
  await topicWithWords(page, topic);

  await page.getByRole("button", { name: `Practise ${topic}`, exact: true }).click();
  const strip = page.getByRole("region", { name: "This practice" });
  for (let i = 1; i <= 4; i++) {
    await page.getByRole("button", { name: "Show answer" }).click();
    await page.getByRole("button", { name: "Pass" }).click();
    await expect(strip.getByText(`${i} / 4`)).toBeVisible();
  }
  await expect(page.getByRole("heading", { name: "Practice done · 4 passed, 0 failed" })).toBeVisible();

  // The front toast is the last grade's: earlier grades' toasts may still be stacked behind it.
  await page.locator('[data-sonner-toast][data-front="true"]').getByRole("button", { name: "Undo" }).click();
  await expect(page.getByRole("button", { name: "Show answer" })).toBeVisible();
  await expect(strip.getByText("3 / 4")).toBeVisible();
  await expect(strip.getByRole("list", { name: "Progress by topic", exact: true }).getByRole("listitem").filter({ hasText: topic })).toContainText("3 of 4");
  await expect(page.getByRole("heading", { name: /^Practice done/ })).toHaveCount(0);
});

import { expect } from "@playwright/test";
import { test } from "./support/test";
import { openDay, seedJournal } from "./support/journal";

/**
 * The writing tools every Document's editor shares (spec #897): the row of
 * formatting buttons, at the desk as on a phone, with Done. Which keys the row
 * has, and what each does, are `EditorAccessoryBar.test.tsx`'s.
 */

test("format at the desk: the row shows at the page's foot while writing, keeps the selection, and Done or Esc ends writing", async ({ page }) => {
  await seedJournal(page, { days: { "2003-04-07": "Say hello" } });
  await openDay(page, "2003-04-07");
  const text = page.locator(".cm-content");
  const row = page.getByRole("toolbar", { name: "Markdown actions", exact: true });
  await expect(text).toContainText("Say hello");
  await expect(row, "only while writing").toHaveCount(0);

  await text.getByText("Say hello").click();
  await page.keyboard.press("End");
  await expect(row).toBeVisible();
  await expect(row.getByRole("button", { name: "Left", exact: true }), "a desk has arrow keys").toHaveCount(0);

  // Select "hello" and make it bold from the row: the caret stays in the text, on it.
  for (let i = 0; i < 5; i++) await page.keyboard.press("Shift+ArrowLeft");
  await row.getByRole("button", { name: "Bold", exact: true }).click();
  await expect(text).toContainText("Say **hello**");
  await expect(text).toBeFocused();
  await page.keyboard.type("there");
  await expect(text, "the selection was kept: typing replaces it").toContainText("Say **there**");

  // Drawn in the page, below the text: the line being written is never under it.
  const line = await text.locator(".cm-activeLine").boundingBox();
  const bar = await row.boundingBox();
  expect(line!.y + line!.height).toBeLessThanOrEqual(bar!.y);

  await row.getByRole("button", { name: "Done", exact: true }).click();
  await expect(row).toHaveCount(0);
  await expect(text).not.toBeFocused();

  await text.getByText("there").click();
  await expect(row).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(row).toHaveCount(0);
  await expect(text).not.toBeFocused();
});

import { expect, type Page } from "@playwright/test";
import { test } from "./support/test";
import { inCore, type Core } from "./support/core";
import { dayFromToday, pickDate } from "./support/date-picker";
import { setTime } from "./support/time-field";

/**
 * An editable Peek (ADR 0085), the guarded-field pattern: a Stat is edited
 * where it is peeked, through the App's own controls, its edit persists, and
 * its guarded kind stays fixed. Each App's one-field edits are component
 * tests of its Peek part (`@lifeline/parts/testing`, #561).
 */

async function workLocally(page: Page) {
  const local = page.getByRole("button", { name: "Work locally" });
  await local.waitFor({ timeout: 3000 }).then(() => local.click(), () => {});
}

/** Put the Documents `make` returns the id of, then open its Peek over the Vault. */
async function peekNew(page: Page, make: (core: Core, stamp: number) => Promise<string>) {
  await page.goto("/vault");
  await workLocally(page);
  const id = await inCore(page, make, Date.now());
  await inCore(page, async (core, docId: string) => core.openPeek(docId), id);
  const dialog = page.getByRole("dialog");
  await dialog.waitFor();
  return { id, dialog };
}

const field = (page: Page, id: string, key: string) => inCore(page, async (core, a: { id: string; key: string }) => (await core.getDocument(a.id))?.[a.key], { id, key });

test("Stats: a Stat's unit is edited in its Peek; its kind stays fixed", async ({ page }) => {
  const { id, dialog } = await peekNew(page, async (core, stamp) => (await core.putDocument({ type: "stat", title: `Push-ups ${stamp}`, kind: "additive", unit: "reps", color: "blue", defaultIncrement: 10 })).id);
  await dialog.getByLabel("Unit").fill("sets");
  // Written on leaving the field (Escape in it would put the stored value back).
  await dialog.getByLabel("Unit").blur();
  await expect.poll(() => field(page, id, "unit")).toBe("sets");
  expect(await field(page, id, "kind")).toBe("additive");
});

test("Life Level: when a Completion happened is corrected on the Habit's page", { tag: "@also-phone" }, async ({ page }) => {
  await page.goto("/app/lifelevel");
  await workLocally(page);
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  yesterday.setHours(9, 0, 0, 0);
  const { habitId, rowId } = await inCore(
    page,
    async (core, occurredAt: string) => {
      const habit = await core.putDocument({ type: "habit", title: `Read ${Date.now()}`, difficulty: "normal", tags: [] });
      const row = await core.putDocument({ type: "habit_completion", title: "Done", habitId: habit.id, occurredAt, note: "A long note about the chapter read on the train home" });
      return { habitId: habit.id, rowId: row.id };
    },
    yesterday.toISOString(),
  );
  await page.goto(`/app/lifelevel/${habitId}`);
  await workLocally(page);

  const when = page.getByRole("button", { name: /^Change when, / });
  await when.click();
  const moment = page.getByRole("dialog", { name: "Change when" });
  const dayBefore = new Date(yesterday);
  dayBefore.setDate(dayBefore.getDate() - 1);
  await pickDate(page, moment.getByRole("button", { name: /^When, / }), dayFromToday(-2));
  await setTime(moment.getByRole("combobox", { name: "Time" }), "07:45");
  await moment.getByRole("button", { name: "Save" }).click();
  await expect(moment).toBeHidden();
  dayBefore.setHours(7, 45);
  await expect.poll(() => field(page, rowId, "occurredAt")).toBe(dayBefore.toISOString());
  await expect(when).toHaveAccessibleName(/7:45/);
  await expect(page.getByRole("button", { name: "Delete this completion" })).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
});

/** When an Entry happened is corrected from its row on the Stat's page (ADR 0142). */
test("Stats: an Entry's day and time are changed from its Stat's page", { tag: "@also-phone" }, async ({ page }) => {
  await page.goto("/vault");
  await workLocally(page);
  const { statId, entryId } = await inCore(
    page,
    async (core, stamp: number) => {
      const stat = await core.putDocument({ type: "stat", title: `Push-ups ${stamp}`, kind: "additive", unit: "reps", color: "blue" });
      const entry = await core.putDocument({ type: "stat_entry", statId: stat.id, value: 20, item: "", ts: new Date(2025, 2, 10, 8, 0).toISOString() });
      return { statId: stat.id, entryId: entry.id };
    },
    Date.now(),
  );
  await page.goto(`/app/stats/${statId}`);
  await workLocally(page);

  const when = page.getByRole("button", { name: /^Change when, / });
  await when.click();
  const dialog = page.getByRole("dialog", { name: "Change when" });
  await dialog.getByRole("button", { name: /^When, / }).click();
  await page.locator('[role="gridcell"][data-day="2025-03-04"] button').click();
  await dialog.getByRole("combobox", { name: "Time" }).fill("18:30");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();
  await expect(when).toHaveAccessibleName(/Mar 4, 2025|4 Mar 2025/);
  await expect(when).toBeFocused();
  await expect.poll(() => field(page, entryId, "ts")).toBe(await page.evaluate(() => new Date(2025, 2, 4, 18, 30).toISOString()));
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

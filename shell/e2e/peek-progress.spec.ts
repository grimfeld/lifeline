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

  await page.getByRole("button", { name: /^When, / }).click();
  const moment = page.getByRole("dialog", { name: "When it happened" });
  const dayBefore = new Date(yesterday);
  dayBefore.setDate(dayBefore.getDate() - 1);
  await pickDate(page, moment.getByRole("button", { name: /^Day, / }), dayFromToday(-2));
  await expect.poll(() => field(page, rowId, "occurredAt")).toBe(dayBefore.toISOString());
  await setTime(moment.getByRole("combobox", { name: "Time" }), "07:45");
  dayBefore.setHours(7, 45);
  await expect.poll(() => field(page, rowId, "occurredAt")).toBe(dayBefore.toISOString());

  await page.keyboard.press("Escape");
  await expect(moment).toBeHidden();
  await expect(page.getByRole("button", { name: /^When, .*7:45/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Delete this completion" })).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
});

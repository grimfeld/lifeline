import { expect } from "@playwright/test";
import { test } from "./support/test";
import { inCore } from "./support/core";
import { dayFromToday } from "./support/date-picker";

/** Upcoming lists only what is scheduled (ADR 0151). */
test("a Task with a day is absent from Upcoming until it is given an hour", async ({ page }) => {
  const title = `Unscheduled ${Date.now()}`;
  const event = `Scheduled ${Date.now()}`;
  const today = dayFromToday(0);
  await page.goto("/calendar?view=upcoming");
  const local = page.getByRole("button", { name: "Work locally" });
  await local.waitFor({ timeout: 3000 }).then(() => local.click(), () => {});
  const id = await inCore(
    page,
    async (core, a: { title: string; event: string; today: string }) => {
      const task = await core.putDocument({ type: "task", title: a.title, status: "active", date: a.today, completedOn: null, recurrence: null, notes: "", tags: [] });
      // Written after the Task: once it is listed, so would the Task be.
      await core.putDocument({ type: "event", title: a.event, notes: "", date: a.today, endDate: null, start: "09:00", end: "10:00", tags: [] });
      return task.id as string;
    },
    { title, event, today },
  );
  await expect(page.getByRole("button", { name: event, exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: title, exact: true })).toHaveCount(0);

  await inCore(page, async (core, a: { id: string; today: string }) => void (await core.addTimeBlock("tasks", a.id, a.today, { start: "14:00", end: "15:00" })), { id, today });
  await expect(page.getByRole("button", { name: title, exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: `Complete ${title}`, exact: true })).toBeVisible();
});

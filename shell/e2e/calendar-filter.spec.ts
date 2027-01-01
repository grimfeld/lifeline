import { expect, type Page } from "@playwright/test";
import { test } from "./support/test";
import { inCore } from "./support/core";

/**
 * The general Calendar's Filter: a switch for each kind of item, kept on this
 * device. Which kind an item is, and what the device keeps, are
 * `calendarKinds.test.ts`'s and `calendarHiddenKinds.test.ts`'s.
 */

async function workLocally(page: Page) {
  const local = page.getByRole("button", { name: "Work locally" });
  await local.waitFor({ timeout: 3000 }).then(() => local.click(), () => {});
}

const win = (page: Page) => page.getByRole("region", { name: "Calendar", exact: true });

test("a kind switched off in Filter leaves every view, and stays off after a reload", async ({ page }) => {
  const stamp = Date.now();
  const event = `Filtered event ${stamp}`;
  const task = `Kept task ${stamp}`;
  await page.goto("/calendar?view=week&d=2027-02-17");
  await workLocally(page);
  await inCore(
    page,
    async (core, t: { event: string; task: string }) => {
      await core.putDocument({ type: "event", title: t.event, date: "2027-02-17", endDate: null, start: "10:00", end: "11:00", notes: "", tags: [] });
      await core.putDocument({ type: "task", title: t.task, status: "active", date: "2027-02-17", completedOn: null, recurrence: null, notes: "", tags: [] });
    },
    { event, task },
  );
  await expect(win(page).getByText(event, { exact: true })).toBeVisible();
  await expect(win(page).getByText(task, { exact: true })).toBeVisible();

  await win(page).getByRole("button", { name: "Filter", exact: true }).click();
  const filter = page.getByRole("dialog", { name: "Filter" });
  await filter.getByRole("checkbox", { name: "Events", exact: true }).click();
  await filter.getByRole("button", { name: "Done" }).click();

  await expect(win(page).getByText(event, { exact: true })).toHaveCount(0);
  await expect(win(page).getByText(task, { exact: true })).toBeVisible();
  // Filter says something is hidden.
  await expect(win(page).getByRole("button", { name: "Filter, on", exact: true })).toBeVisible();

  await page.reload();
  await workLocally(page);
  await expect(win(page).getByText(task, { exact: true })).toBeVisible();
  await expect(win(page).getByText(event, { exact: true })).toHaveCount(0);
  // Another view, the same switches.
  // (Day, not Upcoming: Upcoming lists only what is scheduled, ADR 0151.)
  await page.goto("/calendar?view=day&d=2027-02-17");
  await workLocally(page);
  await expect(win(page).getByText(task, { exact: true })).toBeVisible();
  await expect(win(page).getByText(event, { exact: true })).toHaveCount(0);

  await win(page).getByRole("button", { name: "Filter, on", exact: true }).click();
  await expect(filter.getByRole("checkbox", { name: "Events", exact: true })).not.toBeChecked();
  await filter.getByRole("button", { name: "Clear" }).click();
  await expect(filter.getByRole("checkbox", { name: "Events", exact: true })).toBeChecked();
  await filter.getByRole("button", { name: "Done" }).click();
  await expect(win(page).getByText(event, { exact: true })).toBeVisible();
});

test("the Calendar's Settings show Filter's switches, and switching place keeps them", async ({ page }) => {
  await page.goto("/calendar/settings");
  await workLocally(page);
  const events = win(page).getByRole("checkbox", { name: "Events", exact: true });
  await expect(events).toBeChecked();
  await events.click();
  await expect(events).not.toBeChecked();

  const places = win(page).getByRole("navigation", { name: "Calendar" });
  await places.getByRole("link", { name: "Week", exact: true }).click();
  await win(page).getByRole("button", { name: "Filter, on", exact: true }).click();
  const filter = page.getByRole("dialog", { name: "Filter" });
  await expect(filter.getByRole("checkbox", { name: "Events", exact: true })).not.toBeChecked();
  await filter.getByRole("checkbox", { name: "Tasks", exact: true }).click();
  await filter.getByRole("button", { name: "Done" }).click();

  await places.getByRole("link", { name: "Settings", exact: true }).click();
  await expect(events).not.toBeChecked();
  await expect(win(page).getByRole("checkbox", { name: "Tasks", exact: true })).not.toBeChecked();
});

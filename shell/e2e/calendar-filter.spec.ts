import { expect, type Locator, type Page } from "@playwright/test";
import { test } from "./support/test";
import { inCore } from "./support/core";
import { workLocally } from "./support/journal";

/**
 * The general Calendar's Filter: a switch for each kind of item, kept on this
 * device. Which kind an item is, and what the device keeps, are
 * `calendarKinds.test.ts`'s and `calendarHiddenKinds.test.ts`'s.
 */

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

test("every kind switched off says so, and Show everything brings the items back", async ({ page }) => {
  const event = `Hidden event ${Date.now()}`;
  await page.goto("/calendar?view=week&d=2027-02-17");
  await workLocally(page);
  await inCore(
    page,
    async (core, title: string) => {
      await core.putDocument({ type: "event", title, date: "2027-02-17", endDate: null, start: "10:00", end: "11:00", notes: "", tags: [] });
    },
    event,
  );
  const trigger = win(page).getByRole("button", { name: /^Filter/ });
  await trigger.click();
  // The panel is headed, and closes from its head.
  const filter = page.getByRole("dialog", { name: "Filter" });
  await expect(filter.getByRole("heading", { name: "Filter", exact: true })).toBeVisible();
  const switches = filter.getByRole("checkbox");
  await expect(switches.first()).toBeVisible();
  for (const box of await switches.all()) await box.click();
  await filter.getByRole("button", { name: "Close", exact: true }).click();
  await expect(filter).toHaveCount(0);

  const message = win(page).getByRole("status").filter({ hasText: "Filter is hiding everything" });
  await expect(message).toBeVisible();
  await expect(win(page).getByText(event, { exact: true })).toHaveCount(0);
  await win(page).getByRole("button", { name: "Show everything" }).click();
  await expect(message).toHaveCount(0);
  await expect(win(page).getByText(event, { exact: true })).toBeVisible();
  await expect(trigger).toBeFocused();
});

test("House's Calendar has its Tags bar and no kind switches, whatever Filter hides", async ({ page }) => {
  const chore = `House chore ${Date.now()}`;
  await page.goto("/calendar/settings");
  await workLocally(page);
  const chores = win(page).getByRole("checkbox", { name: "Chores", exact: true });
  await chores.click();
  await expect(chores).not.toBeChecked();
  await inCore(
    page,
    async (core, title: string) => {
      await core.putDocument({ type: "chore", title, status: "active", schedule: { kind: "interval", days: 7 }, anchorDate: "2027-02-17", tags: ["garden"] });
    },
    chore,
  );

  await page.goto("/module/house/calendar?view=month&d=2027-02-17");
  await workLocally(page);
  await expect(page.getByText(chore, { exact: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Tags", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Filter/ })).toHaveCount(0);
});

test("on a phone, Filter's button and switch rows are thumb-sized", { tag: "@phone" }, async ({ page }) => {
  const tall = async (target: Locator) => expect((await target.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  await page.goto("/calendar/settings");
  await workLocally(page);
  await tall(page.locator("label").filter({ hasText: /^Events$/ }));

  await page.goto("/calendar?view=week");
  await workLocally(page);
  const trigger = page.getByRole("button", { name: "Filter", exact: true });
  await tall(trigger);
  await trigger.click();
  await tall(page.getByRole("dialog", { name: "Filter" }).locator("label").filter({ hasText: /^Events$/ }));
});

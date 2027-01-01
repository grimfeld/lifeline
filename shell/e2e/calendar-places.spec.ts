import { expect, type Page } from "@playwright/test";
import { test } from "./support/test";

/**
 * The Calendar's places on the desk (ADR 0152): its views, Events and its
 * Settings down the left of its Window, one marked current, the day in view
 * kept from one to the next. Which place each address marks is
 * `calendarViews.test.ts`'s.
 */

async function workLocally(page: Page) {
  const local = page.getByRole("button", { name: "Work locally" });
  await local.waitFor({ timeout: 3000 }).then(() => local.click(), () => {});
}

const win = (page: Page) => page.getByRole("region", { name: "Calendar", exact: true });
const places = (page: Page) => win(page).getByRole("navigation", { name: "Calendar" });

test("the Calendar's places take it from view to view, to its Settings and back, keeping the day", async ({ page }) => {
  await page.goto("/calendar?view=week&d=2027-02-17");
  await workLocally(page);
  const nav = places(page);
  await expect(nav.getByRole("link")).toHaveText(["Upcoming", "Day", "3 Day", "Week", "Month", "Events", "Settings"]);
  await expect(nav.getByRole("link", { name: "Week" })).toHaveAttribute("aria-current", "page");
  await expect(nav.locator("[aria-current=page]")).toHaveCount(1);
  // The row of view tabs is gone.
  await expect(win(page).getByRole("tablist", { name: "View" })).toHaveCount(0);

  await nav.getByRole("link", { name: "Day", exact: true }).click();
  await expect(page).toHaveURL(/\/calendar\?view=day&d=2027-02-17$/);
  await expect(nav.getByRole("link", { name: "Day", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(nav.locator("[aria-current=page]")).toHaveCount(1);

  await nav.getByRole("link", { name: "Settings" }).click();
  await expect(page).toHaveURL(/\/calendar\/settings$/);
  await expect(nav.getByRole("link", { name: "Settings" })).toHaveAttribute("aria-current", "page");
  await expect(win(page).getByRole("heading", { name: "Opens on" })).toBeVisible();
  // From Settings, a view still opens on the day that was in view.
  await expect(nav.getByRole("link", { name: "Month" })).toHaveAttribute("href", "/calendar?view=month&d=2027-02-17");

  await page.goBack();
  await expect(page).toHaveURL(/\/calendar\?view=day&d=2027-02-17$/);
  await expect(nav.getByRole("link", { name: "Day", exact: true })).toHaveAttribute("aria-current", "page");

  // Events opens inside the Calendar's Window, marked current, and Back returns to the view.
  await nav.getByRole("link", { name: "Events" }).click();
  await expect(page).toHaveURL(/\/calendar\/events$/);
  await expect(nav.getByRole("link", { name: "Events" })).toHaveAttribute("aria-current", "page");
  await expect(nav.locator("[aria-current=page]")).toHaveCount(1);
  await expect(win(page).getByRole("heading", { name: "Events", level: 1 })).toBeVisible();
  await expect(win(page).getByRole("tab")).toHaveText(["Events", "Templates", "Blockers"]);
  await page.goBack();
  await expect(page).toHaveURL(/\/calendar\?view=day&d=2027-02-17$/);
  await expect(nav.getByRole("link", { name: "Day", exact: true })).toHaveAttribute("aria-current", "page");
});

test("Events' old address lands inside the Calendar's Window on the tab it names", async ({ page }) => {
  await page.goto("/app/events?tab=templates");
  await workLocally(page);
  await expect(page).toHaveURL(/\/calendar\/events\?tab=templates$/);
  await expect(places(page).getByRole("link", { name: "Events" })).toHaveAttribute("aria-current", "page");
  await expect(win(page).getByRole("tab", { name: "Templates" })).toHaveAttribute("aria-selected", "true");

  await win(page).getByRole("tab", { name: "Blockers" }).click();
  await expect(page).toHaveURL(/\/calendar\/events\?tab=blockers$/);
});

test("in a narrow Window the Calendar's places are a row above the view", async ({ page }) => {
  // A fresh desk, then the Calendar opened from the Hub: a Window of its own size, with a corner to drag.
  await page.goto("/calendar?view=month");
  await workLocally(page);
  await expect(async () => {
    await workLocally(page);
    for (const close of await page.getByRole("button", { name: /^Close / }).all()) await close.click({ timeout: 2000 });
    await expect(page.getByText("Nothing is open.")).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 20_000 });
  await page.getByRole("navigation", { name: "Hub" }).getByRole("link", { name: "Calendar" }).click();
  const calendar = win(page);
  await expect(calendar).toBeVisible();
  const corner = calendar.locator("[data-window-corner]");
  const c = (await corner.boundingBox())!;
  await page.mouse.move(c.x + 4, c.y + 4);
  await page.mouse.down();
  await page.mouse.move(c.x - 2000, c.y, { steps: 5 });
  await page.mouse.up();
  await expect.poll(async () => Math.round((await calendar.boundingBox())!.width)).toBe(320);

  const row = calendar.locator("[data-module-tabs]");
  await expect(row).toBeVisible();
  await expect(calendar.getByRole("navigation", { name: "Calendar" })).toBeHidden();
  await expect(row.getByRole("link", { name: "Month" })).toHaveAttribute("aria-current", "page");
  await row.getByRole("link", { name: "Settings" }).click();
  await expect(page).toHaveURL(/\/calendar\/settings$/);
});

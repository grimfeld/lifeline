import { expect, type Page } from "@playwright/test";
import { test } from "./support/test";
import { inCore } from "./support/core";

/**
 * The Calendar's places (ADR 0152): on the desk its views, Events and its
 * Settings down the left of its Window, one marked current, the day in view
 * kept from one to the next; on a phone one row of seven equal tabs in the
 * Phone dock, and a phone opens on Day. Which place each address marks is
 * `calendarViews.test.ts`'s; which view opens, `calendarOpening.test.ts`'s.
 */

async function workLocally(page: Page) {
  const local = page.getByRole("button", { name: "Work locally" });
  await local.waitFor({ timeout: 3000 }).then(() => local.click(), () => {});
}

const win = (page: Page) => page.getByRole("region", { name: "Calendar", exact: true });
const places = (page: Page) => win(page).getByRole("navigation", { name: "Calendar" });

test("the Calendar's places take it from view to view, to its Settings and back, keeping the day and the Tag filter", async ({ page }) => {
  const tag = `calplaces${Date.now()}`;
  await page.goto("/calendar?view=week&d=2027-02-17");
  await workLocally(page);
  // A tagged Task, so the Tag filter has a Tag to offer.
  await inCore(
    page,
    async (core, t: string) =>
      void (await core.putDocument({ type: "task", title: `Tagged ${t}`, status: "active", date: "2027-02-17", completedOn: null, recurrence: null, notes: "", tags: [t] })),
    tag,
  );
  const nav = places(page);
  const filterOn = win(page).getByRole("button", { name: "Filter: 1, on", exact: true });
  await expect(nav.getByRole("link")).toHaveText(["Upcoming", "Day", "3 Day", "Week", "Month", "Events", "Settings"]);
  await expect(nav.getByRole("link", { name: "Week" })).toHaveAttribute("aria-current", "page");
  await expect(nav.locator("[aria-current=page]")).toHaveCount(1);
  // The row of view tabs is gone.
  await expect(win(page).getByRole("tablist", { name: "View" })).toHaveCount(0);

  await nav.getByRole("link", { name: "Day", exact: true }).click();
  await expect(page).toHaveURL(/\/calendar\?view=day&d=2027-02-17$/);
  await expect(nav.getByRole("link", { name: "Day", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(nav.locator("[aria-current=page]")).toHaveCount(1);
  // The title names the view and its dates; the browser tab, the Calendar.
  await expect(win(page).getByRole("heading", { level: 1 })).toContainText("Day");
  await expect(page).toHaveTitle("Calendar · Lifeline");

  // Filter by a Tag: it holds through Settings and Events and back.
  await win(page).getByRole("button", { name: "Filter", exact: true }).click();
  const filter = page.getByRole("dialog", { name: "Filter" });
  await filter.getByRole("combobox", { name: "Filter by tag" }).fill(tag);
  await page.getByRole("option", { name: `#${tag}` }).click();
  await filter.getByRole("button", { name: "Done" }).click();
  await expect(filterOn).toBeVisible();

  await nav.getByRole("link", { name: "Settings" }).click();
  await expect(page).toHaveURL(/\/calendar\/settings$/);
  await expect(nav.getByRole("link", { name: "Settings" })).toHaveAttribute("aria-current", "page");
  await expect(win(page).getByRole("heading", { name: "Opens on" })).toBeVisible();
  await expect(page).toHaveTitle("Calendar settings · Lifeline");
  // From Settings, a view still opens on the day that was in view.
  await expect(nav.getByRole("link", { name: "Month" })).toHaveAttribute("href", "/calendar?view=month&d=2027-02-17");

  await page.goBack();
  await expect(page).toHaveURL(/\/calendar\?view=day&d=2027-02-17$/);
  await expect(nav.getByRole("link", { name: "Day", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(filterOn).toBeVisible();

  // Events opens inside the Calendar's Window, marked current, and Back returns to the view.
  await nav.getByRole("link", { name: "Events" }).click();
  await expect(page).toHaveURL(/\/calendar\/events$/);
  await expect(nav.getByRole("link", { name: "Events" })).toHaveAttribute("aria-current", "page");
  await expect(nav.locator("[aria-current=page]")).toHaveCount(1);
  await expect(win(page).getByRole("heading", { name: "Events", level: 1 })).toBeVisible();
  await expect(win(page).getByRole("tab")).toHaveText(["Events", "Templates", "Blockers"]);
  await expect(page).toHaveTitle("Events · Lifeline");
  await page.goBack();
  await expect(page).toHaveURL(/\/calendar\?view=day&d=2027-02-17$/);
  await expect(nav.getByRole("link", { name: "Day", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(filterOn).toBeVisible();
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

  // The row is the Calendar's navigation at this width; the sidebar's is hidden.
  const row = calendar.getByRole("navigation", { name: "Calendar" });
  await expect(row).toHaveCount(1);
  await expect(row.locator("[data-module-tabs]")).toBeVisible();
  await expect(row.getByRole("link")).toHaveText(["Upcoming", "Day", "3 Day", "Week", "Month", "Events", "Settings"]);
  await expect(row.getByRole("link", { name: "Month" })).toHaveAttribute("aria-current", "page");
  await row.getByRole("link", { name: "Settings" }).click();
  await expect(page).toHaveURL(/\/calendar\/settings$/);
});

test("on a phone the Calendar's places are one row of seven equal tabs above the Phone bar", { tag: "@phone" }, async ({ page }) => {
  await page.goto("/calendar?view=week&d=2027-02-17");
  await workLocally(page);
  const row = page.getByRole("navigation", { name: "Calendar" });
  const tabs = row.getByRole("link");
  await expect(tabs).toHaveText(["Upcoming", "Day", "3 Day", "Week", "Month", "Events", "Settings"]);
  await expect(row.getByRole("link", { name: "Week" })).toHaveAttribute("aria-current", "page");
  // No view menu under the title: the tabs switch the view.
  await expect(page.getByRole("button", { name: "Change view" })).toHaveCount(0);

  // The row doesn't scroll, each tab is a thumb's 44 px, and every name is whole.
  expect(await row.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  for (const tab of await tabs.all()) {
    const box = (await tab.boundingBox())!;
    expect(box.width, await tab.innerText()).toBeGreaterThanOrEqual(44);
    expect(box.height, await tab.innerText()).toBeGreaterThanOrEqual(44);
    // The name itself, inside the tab's label.
    expect(await tab.locator("span").last().evaluate((el) => el.scrollWidth <= el.clientWidth), await tab.innerText()).toBe(true);
  }
  // Right above the Phone bar, with the view's controls (Jump to date among them) on the line above.
  const rowBox = (await row.boundingBox())!;
  const bar = (await page.getByRole("button", { name: "Calendar", exact: true }).boundingBox())!;
  expect(rowBox.y + rowBox.height, "the row sits on the Phone bar").toBeLessThanOrEqual(bar.y + 1);
  expect(rowBox.y + rowBox.height, "the row sits on the Phone bar").toBeGreaterThan(bar.y - 8);
  const jump = (await page.getByRole("button", { name: "Jump to date" }).boundingBox())!;
  expect(jump.y).toBeLessThan(rowBox.y);
  expect(jump.y).toBeGreaterThan(rowBox.y - 80);

  await row.getByRole("link", { name: "Month" }).click();
  await expect(page).toHaveURL(/\/calendar\?view=month&d=2027-02-17$/);
  await expect(row.getByRole("link", { name: "Month" })).toHaveAttribute("aria-current", "page");
});

test("a phone opens the Calendar on Day, and one that remembered a view before does too, once", { tag: "@phone" }, async ({ page }) => {
  // A fresh phone.
  await page.goto("/calendar");
  await workLocally(page);
  const row = page.getByRole("navigation", { name: "Calendar" });
  await expect(row.getByRole("link", { name: "Day", exact: true })).toHaveAttribute("aria-current", "page");

  // A phone that remembered Upcoming before phones opened on Day.
  await page.evaluate(() => {
    localStorage.setItem("lifeline:calendar-view:general", "upcoming");
    localStorage.removeItem("lifeline:calendar-view:general:phone-opens-on-day");
  });
  await page.goto("/calendar");
  await workLocally(page);
  await expect(row.getByRole("link", { name: "Day", exact: true })).toHaveAttribute("aria-current", "page");

  // Then it remembers as before.
  await row.getByRole("link", { name: "Upcoming" }).click();
  await expect(row.getByRole("link", { name: "Upcoming" })).toHaveAttribute("aria-current", "page");
  await page.goto("/calendar");
  await workLocally(page);
  await expect(row.getByRole("link", { name: "Upcoming" })).toHaveAttribute("aria-current", "page");
});

test("on a phone Day's strip of seven days sits above the hours, and the dock holds two rows", { tag: "@phone" }, async ({ page }) => {
  await page.goto("/calendar?view=day&d=2027-02-17");
  await workLocally(page);
  const strip = page.locator("[data-day-strip]");
  await expect(strip.getByRole("button")).toHaveCount(7);

  // Above the hours, in the page rather than the dock.
  const dock = page.locator("[data-phone-dock-line]");
  await expect(dock.locator("[data-day-strip]")).toHaveCount(0);
  const stripBox = (await strip.boundingBox())!;
  const hours = (await page.getByText("all day", { exact: true }).boundingBox())!;
  expect(stripBox.y + stripBox.height, "the strip is above the hours").toBeLessThanOrEqual(hours.y);

  // The dock's two rows: the view's controls on one line, then the places.
  const boxes = await Promise.all((await dock.getByRole("button").all()).map(async (b) => (await b.boundingBox())!));
  const middles = boxes.map((b) => b.y + b.height / 2);
  expect(Math.max(...middles) - Math.min(...middles), "the view's controls share one line").toBeLessThan(8);
  const row = (await page.getByRole("navigation", { name: "Calendar" }).boundingBox())!;
  expect(Math.max(...boxes.map((b) => b.y + b.height))).toBeLessThanOrEqual(row.y + 1);

  await strip.getByRole("button", { name: /19/ }).click();
  await expect(page).toHaveURL(/\/calendar\?view=day&d=2027-02-19$/);
});

test("House's Calendar keeps its own switch of two views, and has no places", { tag: "@also-phone" }, async ({ page, isMobile }) => {
  await page.goto("/module/house/calendar");
  await workLocally(page);
  await expect(page.getByRole("navigation", { name: "Calendar" })).toHaveCount(0);
  if (isMobile) {
    await page.getByRole("button", { name: "Change view" }).click();
    await expect(page.getByRole("menuitemradio")).toHaveText(["Upcoming", "Month"]);
    await page.getByRole("menuitemradio", { name: "Month" }).click();
    await expect(page).toHaveURL(/[?&]view=month/);
  } else {
    const views = page.getByRole("tablist", { name: "View" });
    await expect(views.getByRole("tab")).toHaveText(["Upcoming", "Month"]);
    await views.getByRole("tab", { name: "Month" }).click();
    await expect(page).toHaveURL(/[?&]view=month/);
    await expect(views.getByRole("tab", { name: "Month" })).toHaveAttribute("aria-selected", "true");
    // Its own header, titled as before.
    await expect(page.getByRole("heading", { name: "Calendar", level: 1 })).toBeVisible();
  }
});

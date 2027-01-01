import { expect, type Locator, type Page } from "@playwright/test";
import { test } from "./support/test";
import { openCalendar, pickDate } from "./support/date-picker";
import { inCore } from "./support/core";

/**
 * "Jump to date" is a Date picker button (ADR 0087): picking a day goes there
 * at once. On a phone the Calendar's sits in its Phone dock (ADR 0064). A
 * Part's "Read on another day" is one too, capped at today. On a phone a
 * swipe pages the Calendar too, but never one starting in its dock.
 */

async function workLocally(page: Page) {
  const local = page.getByRole("button", { name: "Work locally" });
  await local.waitFor({ timeout: 3000 }).then(() => local.click(), () => {});
}

/** The page's local day `offset` days from today, `YYYY-MM-DD`. */
const pageDay = (page: Page, offset = 0) =>
  page.evaluate((n) => {
    const d = new Date();
    d.setDate(d.getDate() + n);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }, offset);

test("the Calendar jumps to a picked day and shows it", { tag: "@also-phone" }, async ({ page, isMobile }) => {
  await page.goto("/calendar?view=month");
  await workLocally(page);
  const jump = page.getByRole("button", { name: "Jump to date" });
  await expect(jump).toBeVisible();
  if (isMobile) {
    // In the Phone dock, below the calendar it pages.
    const box = (await jump.boundingBox())!;
    expect(box.y, "the button sits low on the screen").toBeGreaterThan((page.viewportSize()!.height * 2) / 3);
  }
  await pickDate(page, jump, "2027-02-14");
  await expect(page).toHaveURL(/[?&]d=2027-02-14/);
  await expect(page.getByText("February 2027").first()).toBeVisible();
});

test("on a phone a swipe pages the Calendar, and one starting on its controls does not", { tag: "@phone" }, async ({ page }) => {
  await page.goto("/calendar?view=week&d=2027-02-17");
  await workLocally(page);
  const controls = page.getByRole("button", { name: "Today" });
  await expect(controls).toBeVisible();

  // A finger moving left, quickly: down on `target`, up 120 px further left.
  const swipeLeft = (target: Locator) =>
    target.evaluate((el) => {
      const touch = (x: number) => new Touch({ identifier: 1, target: el, clientX: x, clientY: 300 });
      el.dispatchEvent(new TouchEvent("touchstart", { bubbles: true, touches: [touch(240)], changedTouches: [touch(240)] }));
      el.dispatchEvent(new TouchEvent("touchend", { bubbles: true, touches: [], changedTouches: [touch(120)] }));
    });

  // On the controls in the dock: the week stays.
  await swipeLeft(controls);
  await expect(page).toHaveURL(/[?&]d=2027-02-17/);

  // On the week itself: the next one.
  await swipeLeft(page.locator("[data-col]").first());
  await expect(page).toHaveURL(/[?&]d=2027-02-24/);
});

test("a Part is marked read on a day picked before today, and no later day can be picked", { tag: "@also-phone" }, async ({ page, isMobile }) => {
  const title = `Chaptered ${Date.now()}`;
  await page.goto("/app/library");
  await workLocally(page);
  const id = await inCore(
    page,
    async (core, t: string) =>
      (
        await core.putDocument({
          type: "book",
          title: t,
          tags: [],
          authors: [],
          externalKey: "",
          coverUrl: "",
          size: 0,
          year: 0,
          reason: "",
          slot: 0,
          addedOn: "2026-01-01",
          acquiredOn: "",
          slottedOn: "",
          startedOn: "2026-01-01",
          finishedOn: "",
          liked: false,
          rating: 0,
          engagement: "IN_PROGRESS",
          acquisition: "OWNED",
          partsTracked: true,
          partCount: 5,
          caughtUpGroup: 0,
          caughtUpPart: 0,
        })
      ).id as string,
    title,
  );
  await page.getByRole("button", { name: `Open ${title}` }).first().click();
  // The work opens on a page of its own, not a dialog.
  await expect(page).toHaveURL(new RegExp(`/app/library/works/${id}$`));
  const work = page;
  // A tap opens the Part rather than marking it: a switch on the desk, a Select on a phone (ADR 0064).
  if (isMobile) {
    await work.getByRole("combobox", { name: "A tap" }).click();
    await page.getByRole("option", { name: "Tap opens" }).click();
  } else {
    await work.getByRole("radio", { name: "Tap opens" }).click();
  }
  await work.locator('[title^="Chapter 2"]').click();
  const another = page.getByRole("button", { name: "Read on another day" });

  await another.click();
  const [today, tomorrow] = [await pageDay(page), await pageDay(page, 1)];
  const calendar = openCalendar(page);
  await expect(calendar).toBeVisible();
  if (tomorrow.slice(0, 7) === today.slice(0, 7)) await expect(calendar.locator(`[data-day="${tomorrow}"] button`)).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(calendar).toBeHidden();

  await pickDate(page, another, "2026-01-15");
  await expect
    .poll(() =>
      inCore(
        page,
        async (core, workId: string) =>
          (await core.documentsWhere("library_part", "work", workId)).map((p) => `${p.number}:${p.readOn}`),
        id,
      ),
    )
    .toEqual(["2:2026-01-15"]);
});

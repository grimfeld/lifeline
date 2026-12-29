import { expect, type Page } from "@playwright/test";
import { test } from "./support/test";
import type { Placement } from "@lifeline/core";
import { inCore } from "./support/core";
import { unfoldDaylog } from "./support/journal";
import { datePickerLabelled, dayFromToday, openCalendar, pickDate, pickInCalendar } from "./support/date-picker";
import { setTime } from "./support/time-field";

/**
 * Tasks and the Calendar App edit their Documents in a Peek (ADR 0085): each
 * through its own controls, the guarded Fields through its own operations,
 * from wherever the Document was peeked.
 */

async function workLocally(page: Page) {
  const local = page.getByRole("button", { name: "Work locally" });
  await local.waitFor({ timeout: 3000 }).then(() => local.click(), () => {});
}

async function peek(page: Page, id: string) {
  await inCore(page, async (core, docId: string) => core.openPeek(docId), id);
  // The first dialog: a Date picker's popover is a later one.
  return page.getByRole("dialog").first();
}

const field = (page: Page, id: string) => inCore(page, async (core, docId: string) => (await core.getDocument(docId))!, id);

test("a Task peeked from the Vault is moved to another day and given notes there", async ({ page }) => {
  const stamp = Date.now();
  await page.goto("/vault");
  await workLocally(page);
  const id = await inCore(
    page,
    async (core, title: string) =>
      (await core.putDocument({ type: "task", title, status: "active", date: "2026-03-02", completedOn: null, recurrence: null, notes: "", tags: [] })).id as string,
    `Call the dentist ${stamp}`,
  );

  const dialog = await peek(page, id);
  await pickDate(page, dialog.getByLabel("Day"), "2026-03-05");
  await dialog.getByLabel("Notes").fill("Ask about the crown");
  await expect.poll(async () => { const d = await field(page, id); return { date: d.date, notes: d.notes }; }).toEqual({ date: "2026-03-05", notes: "Ask about the crown" });

  // The day is optional: Clear puts the Task back in the Unassigned pool, and back.
  await dialog.getByLabel("Day").click();
  await page.getByRole("button", { name: "Clear" }).click();
  await expect(openCalendar(page)).toBeHidden();
  await expect.poll(async () => (await field(page, id)).date).toBeNull();
  await expect(dialog.getByLabel("Day")).toHaveText(/Unassigned/);
  await pickDate(page, dialog.getByLabel("Day"), "2026-03-05");
  await expect.poll(async () => (await field(page, id)).date).toBe("2026-03-05");

  await dialog.getByRole("button", { name: "Done", exact: true }).click();
  await expect.poll(async () => Boolean((await field(page, id)).completedOn)).toBe(true);
  await expect(dialog.getByRole("button", { name: "Not done" })).toBeVisible();
});

test("a Task's Estimate is picked, typed and cleared back to none in its Peek", async ({ page }) => {
  const stamp = Date.now();
  await page.goto("/vault");
  await workLocally(page);
  const id = await inCore(
    page,
    async (core, title: string) =>
      (await core.putDocument({ type: "task", title, status: "active", date: null, completedOn: null, recurrence: null, notes: "", tags: [] })).id as string,
    `Write the report ${stamp}`,
  );

  const dialog = await peek(page, id);
  const estimate = dialog.getByRole("group", { name: "Estimate" });
  await expect(estimate.getByRole("button", { name: "None" })).toHaveAttribute("aria-pressed", "true");

  await estimate.getByRole("button", { name: "1h 30m" }).click();
  await expect.poll(async () => (await field(page, id)).estimate).toBe(90);

  // Any other length is typed, the way it reads.
  const other = estimate.getByRole("textbox");
  await other.fill("2d 8h");
  await other.press("Enter");
  await expect.poll(async () => (await field(page, id)).estimate).toBe(56 * 60);
  await expect(other).toHaveValue("2d 8h");

  // None leaves the Task with no Estimate at all.
  await estimate.getByRole("button", { name: "None" }).click();
  await expect.poll(async () => (await field(page, id)).estimate).toBeNull();
  await expect(other).toHaveValue("");
});

test("a Task is moved by tapping a day in the Move dialog, and Cancel backs out", { tag: "@also-phone" }, async ({ page }) => {
  const stamp = Date.now();
  const title = `Renew the passport ${stamp}`;
  await page.goto("/app/tasks");
  await workLocally(page);
  const id = await inCore(
    page,
    async (core, t: string) =>
      (await core.putDocument({ type: "task", title: t, status: "active", date: "2026-03-02", completedOn: null, recurrence: null, notes: "", tags: [] })).id as string,
    title,
  );
  const openMove = async () => {
    const row = page.locator("div").filter({ hasText: title, has: page.getByRole("button", { name: "More" }) }).last();
    await row.getByRole("button", { name: "More" }).click();
    await page.getByRole("menuitem", { name: "Move to day…" }).click();
    const dialog = page.getByRole("dialog", { name: `Move "${title}"` });
    await expect(dialog).toBeVisible();
    return dialog;
  };

  // Cancel backs out with the day unchanged.
  let dialog = await openMove();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toBeHidden();
  expect((await field(page, id)).date).toBe("2026-03-02");

  // The calendar sits in the dialog itself: no native date input, no Move button.
  dialog = await openMove();
  await expect(dialog.locator('input[type="date"]')).toHaveCount(0);
  await expect(dialog.getByRole("button", { name: "Move", exact: true })).toHaveCount(0);
  await pickInCalendar(dialog.locator('[data-slot="calendar"]'), "2026-03-09");
  await expect(dialog).toBeHidden();
  await expect(page.getByText(/Moved to .*(9 Mar|Mar 9)/)).toBeVisible();
  await expect.poll(async () => (await field(page, id)).date).toBe("2026-03-09");
});

// --- the day a Task was done is corrected through the Tasks App (ADR 0142) ---

test("a Task ticked on the Tasks page is put on an earlier day through the toast's Another day, and the Daylog follows", { tag: "@also-phone" }, async ({ page }) => {
  const title = `Return the drill ${Date.now()}`;
  const earlier = dayFromToday(-2);
  await page.goto("/app/tasks");
  await workLocally(page);
  const id = await inCore(
    page,
    async (core, a: { title: string; today: string; day: string }) => {
      const task = await core.putDocument({ type: "task", title: a.title, status: "active", date: a.today, completedOn: null, recurrence: null, notes: "", tags: [] });
      // The earlier Day, written, so its Daylog shows.
      if (!(await core.documentsOf("daily")).some((d: { title: string }) => d.title === a.day)) await core.createDocument({ type: "daily", title: a.day, body: "```daylog\n```\n" });
      return task.id as string;
    },
    { title, today: dayFromToday(0), day: earlier },
  );

  const row = page.locator("div").filter({ hasText: title, has: page.getByRole("button", { name: "More" }) }).last();
  await row.getByRole("button", { name: "Mark done" }).click();
  await expect.poll(async () => (await field(page, id)).completedOn).toBe(dayFromToday(0));

  await page.locator("[data-sonner-toast]", { hasText: `${title} done` }).getByRole("button", { name: "Another day" }).click();
  const dialog = page.getByRole("dialog", { name: "Another day" });
  await expect(dialog).toContainText(title);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), "nothing scrolls sideways").toBe(true);
  await pickInCalendar(dialog.locator('[data-slot="calendar"]'), earlier);
  await expect(dialog).toBeHidden();
  await expect.poll(async () => (await field(page, id)).completedOn).toBe(earlier);

  await page.goto(`/app/journal?d=${earlier}`);
  await workLocally(page);
  await unfoldDaylog(page);
  await expect(page.getByRole("listitem").filter({ hasText: title })).toContainText("Completed");
});

test("a done Task's day, and each completed repeat's of a recurring one, is changed in its Peek", { tag: "@also-phone" }, async ({ page }) => {
  const stamp = Date.now();
  await page.goto("/vault");
  await workLocally(page);
  // Twelve repeats done, a week apart: the Peek lists ten, then the rest with Show more.
  const due = Array.from({ length: 12 }, (_, k) => dayFromToday(-7 * (k + 1)));
  const { once, weekly } = await inCore(
    page,
    async (core, a: { stamp: number; done: string; due: string[] }) => {
      const once = await core.putDocument({ type: "task", title: `Call the bank ${a.stamp}`, status: "active", date: a.done, completedOn: a.done, recurrence: null, notes: "", tags: [] });
      const weekly = await core.putDocument({ type: "task", title: `Water the plants ${a.stamp}`, status: "active", date: null, createdAt: a.due[a.due.length - 1], completedOn: null, recurrence: { kind: "weekly", weekdays: [0, 1, 2, 3, 4, 5, 6] }, notes: "", tags: [] });
      for (const d of a.due) await core.putDocument({ type: "task_occurrence", title: "", taskId: weekly.id, sourceDate: d, movedTo: null, completedOn: d });
      return { once: once.id as string, weekly: weekly.id as string };
    },
    { stamp, done: dayFromToday(-1), due },
  );

  // A one-time Task: Done shows its day, ready to change; it has no Clear.
  let dialog = await peek(page, once);
  await pickDate(page, datePickerLabelled(dialog, "Done"), dayFromToday(-3));
  await expect.poll(async () => { const d = await field(page, once); return { completedOn: d.completedOn, date: d.date }; }).toEqual({ completedOn: dayFromToday(-3), date: dayFromToday(-1) });
  await datePickerLabelled(dialog, "Done").click();
  await expect(openCalendar(page)).toBeVisible();
  await expect(page.getByRole("button", { name: "Clear" })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(openCalendar(page)).toBeHidden();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();

  // A recurring Task: its completed repeats, the latest due first, ten at a time.
  dialog = await peek(page, weekly);
  const completed = dialog.getByRole("region", { name: "Completed" });
  await expect(completed.getByRole("listitem")).toHaveCount(10);
  await completed.getByRole("button", { name: /^Show more/ }).click();
  await expect(completed.getByRole("listitem")).toHaveCount(12);
  await expect(completed.getByRole("button", { name: /^Show more/ })).toHaveCount(0);

  // The latest repeat was done the day before it was due: the day it was due stays.
  const [latest] = due;
  await pickDate(page, completed.getByRole("listitem").first().getByLabel(/^Done, due /), dayFromToday(-8));
  const stored = () => inCore(page, async (core, a: { id: string; day: string }) => (await core.documentsOf("task_occurrence")).find((o) => o.taskId === a.id && o.sourceDate === a.day)?.completedOn, { id: weekly, day: latest! });
  await expect.poll(stored).toBe(dayFromToday(-8));
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), "nothing scrolls sideways").toBe(true);
});

test("an Event peeked from the Vault gets a time there", { tag: "@also-phone" }, async ({ page }) => {
  const stamp = Date.now();
  await page.goto("/vault");
  await workLocally(page);
  const id = await inCore(
    page,
    async (core, title: string) =>
      (await core.putDocument({ type: "event", title, date: "2026-03-02", endDate: null, start: null, end: null, notes: "", tags: [] })).id as string,
    `Standup ${stamp}`,
  );

  const dialog = await peek(page, id);
  await dialog.getByRole("checkbox", { name: "All day" }).click();
  const start = dialog.getByRole("combobox", { name: "Start" });
  const end = dialog.getByRole("combobox", { name: "End" });
  // Unticking All day gives the Event 09:00–10:00; wait for it to be stored, or typing
  // the start can race the default (seen on the phone, where saving is slower).
  await expect.poll(async () => { const d = await field(page, id); return { start: d.start, end: d.end }; }).toEqual({ start: "09:00", end: "10:00" });
  await expect(start).toHaveValue(/^0?9:00/);
  // Moving the start keeps the length: 09:00–10:00 becomes 10:30–11:30.
  await setTime(start, "10:30");
  await expect.poll(async () => { const d = await field(page, id); return { date: d.date, start: d.start, end: d.end }; }).toEqual({ date: "2026-03-02", start: "10:30", end: "11:30" });
  await expect(dialog.getByText(/^until .+ · 1h$/)).toBeVisible();
  await setTime(end, "11:00");
  await expect.poll(async () => { const d = await field(page, id); return { date: d.date, start: d.start, end: d.end }; }).toEqual({ date: "2026-03-02", start: "10:30", end: "11:00" });
  await expect(dialog.getByText(/^until .+ · 30m$/)).toBeVisible();
  // An End before the Start (the next day's, ADR 0090) and one equal to it (refused) are eventForm.test.ts's.
});

test("an Event peeked from the Vault takes Notes and Tags through the Event Form, written as they change", async ({ page }) => {
  const stamp = Date.now();
  await page.goto("/vault");
  await workLocally(page);
  const id = await inCore(
    page,
    async (core, title: string) =>
      (await core.putDocument({ type: "event", title, date: "2026-03-02", endDate: null, start: null, end: null, notes: "", tags: [] })).id as string,
    `Review ${stamp}`,
  );
  const dialog = await peek(page, id);
  const form = dialog.getByRole("group", { name: "Event" });
  await form.getByLabel("Notes").fill("Room 4");
  await form.getByPlaceholder("Add tag…").fill("work");
  await form.getByPlaceholder("Add tag…").press("Enter");
  await expect.poll(async () => { const d = await field(page, id); return { notes: d.notes, tags: d.tags }; }).toEqual({ notes: "Room 4", tags: ["work"] });
});

/**
 * A People field in a Peek (#446, #447): a Person picked by alias is stored at
 * once, removed, picked again, and then shows on their Timeline via the field.
 */
async function pickAndRemovePerson(page: Page, id: string, title: string, label: "With" | "For", key: "with" | "for") {
  const anne = await inCore(page, async (core) => (await core.createDocument({ type: "contacts_person", title: "Anne Verhoeven", fields: { aliases: ["Annie"] } })).id as string, null);
  const stored = async () => ((await field(page, id))[key] as string[] | undefined) ?? [];
  const dialog = await peek(page, id);
  const input = dialog.getByRole("combobox", { name: label });
  // Between Notes and Tags, as in the dialogs.
  const top = async (loc: ReturnType<typeof dialog.getByLabel>) => (await loc.boundingBox())!.y;
  const [notesY, fieldY, tagsY] = [await top(dialog.getByLabel("Notes")), await top(input), await top(dialog.getByPlaceholder("Add tag…"))];
  expect(notesY).toBeLessThan(fieldY);
  expect(fieldY).toBeLessThan(tagsY);
  const pick = async () => {
    await input.fill("Annie");
    await page.getByRole("option", { name: /Anne Verhoeven/ }).click();
    await expect.poll(stored).toEqual([anne]);
  };

  await pick();
  await expect(dialog.getByText("Anne Verhoeven")).toBeVisible();
  await dialog.getByRole("button", { name: "Remove Anne Verhoeven" }).click();
  await expect.poll(stored).toEqual([]);
  await pick();

  await page.goto(`/app/people/person/${anne}`);
  await workLocally(page);
  const timeline = page.getByRole("region", { name: "Timeline" });
  await expect(timeline).toContainText(title);
  await expect(timeline).toContainText(`via ${label}`);
}

test("a Task's For is edited in its Peek: a Person picked by alias is stored at once, removed, and added again onto their Timeline", async ({ page }) => {
  const title = `Buy a present ${Date.now()}`;
  await page.goto("/vault");
  await workLocally(page);
  const id = await inCore(
    page,
    async (core, t: string) => (await core.putDocument({ type: "task", title: t, status: "active", date: null, completedOn: null, recurrence: null, notes: "", tags: [] })).id as string,
    title,
  );
  await pickAndRemovePerson(page, id, title, "For", "for");
});

test("an Event's Peek nudges the Start, sets a length and moves to Tomorrow, written at once, an overnight End on the next day", async ({ page }) => {
  const stamp = Date.now();
  await page.goto("/vault");
  await workLocally(page);
  const id = await inCore(
    page,
    async (core, title: string) =>
      (await core.putDocument({ type: "event", title, date: "2099-03-02", endDate: null, start: "09:00", end: "10:00", notes: "", tags: [] })).id as string,
    `Quick timing ${stamp}`,
  );
  const dialog = await peek(page, id);
  const stored = async () => { const d = await field(page, id); return { date: d.date, endDate: d.endDate, start: d.start, end: d.end }; };

  await dialog.getByRole("button", { name: "15 minutes later" }).click();
  await expect.poll(stored).toEqual({ date: "2099-03-02", endDate: null, start: "09:15", end: "10:15" });
  await dialog.getByRole("button", { name: "15 minutes earlier" }).click();
  await dialog.getByRole("button", { name: "15 minutes earlier" }).click();
  await expect.poll(stored).toEqual({ date: "2099-03-02", endDate: null, start: "08:45", end: "09:45" });

  await dialog.getByRole("group", { name: "Length", exact: true }).getByRole("button", { name: "2h", exact: true }).click();
  await expect.poll(stored).toEqual({ date: "2099-03-02", endDate: null, start: "08:45", end: "10:45" });

  await dialog.getByRole("button", { name: "Tomorrow" }).click();
  await expect.poll(async () => (await stored()).date).not.toBe("2099-03-02");
  expect(await stored()).toMatchObject({ start: "08:45", end: "10:45" });

  // An End earlier than the Start lands on the next day (ADR 0090).
  await setTime(dialog.getByRole("combobox", { name: "End" }), "07:00");
  await expect.poll(async () => (await stored()).endDate).not.toBeNull();

  // There is one set of day and time controls, never two.
  await expect(dialog.getByRole("combobox", { name: "Start" })).toHaveCount(1);
  await expect(dialog.getByRole("button", { name: "15 minutes earlier" })).toHaveCount(1);
});

// --- On a phone the Peek is a bottom sheet, and what was tapped is scrolled above it (ADR 0124) ---

test.describe("on a phone, what was tapped on the hours is scrolled above the Peek's sheet", { tag: "@phone" }, () => {
  /** Tapped from low on the screen, the item ends up above the sheet once it has settled: wholly, or (one taller than the room above the sheet) from its start. */
  async function tapAndExpectAboveSheet(page: Page, item: ReturnType<Page["locator"]>, title: string) {
    await item.evaluate((el) => el.scrollIntoView({ block: "end" }));
    const before = (await item.boundingBox())!;
    expect(before.y, "the item starts low on the screen, where the sheet will cover it").toBeGreaterThan(780 / 2);
    // Held before the tap: once the sheet is up, the page behind it is hidden from role queries.
    const held = (await item.elementHandle())!;
    await item.tap();
    const sheet = page.getByRole("dialog", { name: title, exact: true });
    await expect(sheet.getByRole("combobox", { name: "Start" })).toBeVisible();
    await expect
      .poll(async () => {
        const [a, s] = [await held.boundingBox(), await sheet.boundingBox()];
        return !!a && !!s && a.y >= 0 && a.y + Math.min(a.height, 24) <= s.y + 1 ? true : JSON.stringify({ a, s });
      })
      .toBe(true);
  }

  test("from the Week", async ({ page }) => {
    const stamp = `Week late ${Date.now()}`;
    await page.goto("/calendar?view=week&d=2026-11-09");
    await workLocally(page);
    await inCore(page, async (core, title: string) => void (await core.putDocument({ type: "event", title, notes: "", date: "2026-11-10", endDate: null, start: "21:00", end: "22:00", tags: [] })), stamp);
    await tapAndExpectAboveSheet(page, page.locator('[data-col="2026-11-10"] [data-focus-key]', { hasText: stamp }), stamp);
  });
});

// --- a work chip's actions (Push, Move to day…, Unplace) reach a phone through its Peek ---

test.describe("on a phone, a Task on the Month is pushed, moved or unplaced from its Peek", { tag: "@phone" }, () => {
  test("Move to day… and Unplace in the Peek's Time block section", async ({ page }) => {
    const title = `Month chip ${Date.now()}`;
    await page.goto("/calendar?view=month&d=2026-11-09");
    await workLocally(page);
    const id = await inCore(page, async (core, t: string) => (await core.putDocument({ type: "task", title: t, status: "active", date: "2026-11-10", completedOn: null, recurrence: null, estimateMin: 30, notes: "", tags: [] })).id as string, title);
    await page.locator("[data-focus-key]", { hasText: title }).tap();
    const sheet = page.getByRole("dialog", { name: title, exact: true });
    const section = sheet.getByRole("region", { name: "Time block" });
    await expect(section.getByRole("button", { name: "Push" })).toBeVisible();
    await expect(section.getByRole("button", { name: "Unplace" })).toBeVisible();
    await section.getByRole("button", { name: "Move to day…" }).tap();
    const dialog = page.getByRole("dialog", { name: `Move "${title}"` });
    await pickDate(page, dialog.getByLabel(/^Day, /), "2026-11-12");
    await dialog.getByRole("button", { name: "Move" }).tap();
    await expect.poll(async () => (await field(page, id)).date).toBe("2026-11-12");
    await expect(sheet).toBeHidden();

    await page.locator("[data-focus-key]", { hasText: title }).tap();
    await sheet.getByRole("region", { name: "Time block" }).getByRole("button", { name: "Unplace" }).tap();
    await expect.poll(async () => (await field(page, id)).date).toBeNull();
    await expect(sheet).toBeHidden();
  });
});

// --- a visit's timing outlives a link followed in the Peek and Back (F1) ---

/** A Task on Tue 10 Nov with a 45-minute Estimate and no block yet, and another Task to follow a link to; the Week open. */
async function addChipTask(page: Page, title: string): Promise<{ id: string; other: string }> {
  await page.goto("/calendar?view=week&d=2026-11-09");
  await workLocally(page);
  return inCore(
    page,
    async (core, title: string) => {
      const task = (t: string) => core.putDocument({ type: "task", title: t, status: "active", date: "2026-11-10", completedOn: null, recurrence: null, notes: "", tags: [], estimate: 45 });
      return { id: (await task(title)).id, other: (await task(`Linked task ${Date.now()}`)).id };
    },
    title,
  );
}

/** The Task's Time blocks, live (removed ones left out). */
const storedBlocks = (page: Page, taskId: string) =>
  inCore(
    page,
    async (core, taskId: string) => {
      const rows = await core.all<Placement>("placements");
      return rows.filter((p) => p.itemId === taskId && p.start).map((p) => ({ date: p.date, start: p.start, end: p.end }));
    },
    taskId,
  );

/** Follow a link in the open Peek to `docId`, then come back with its Back button. */
async function followAndComeBack(page: Page, peek: ReturnType<Page["getByRole"]>, docId: string) {
  await inCore(page, async (core, id: string) => core.pushPeek(id), docId);
  await peek.getByRole("button", { name: "Back", exact: true }).click();
}

test("a chip given a time in its Peek, then left by a link and come back to, nudges the same block; the close Undo removes it", async ({ page }) => {
  const title = `Pay rent ${Date.now()}`;
  const { id, other } = await addChipTask(page, title);
  await page.locator("[data-focus-key]").filter({ hasText: title }).first().click();
  const peek = page.getByRole("dialog", { name: title, exact: true });
  const timing = peek.getByRole("region", { name: "Time block" });
  await setTime(timing.getByRole("combobox", { name: "Start" }), "09:30");
  await expect.poll(() => storedBlocks(page, id)).toEqual([{ date: "2026-11-10", start: "09:30", end: "10:15" }]);

  await followAndComeBack(page, page.getByRole("dialog").first(), other);
  await expect(timing.getByRole("combobox", { name: "Start" }), "the visit's own time, not the chip's").toHaveValue("09:30");
  await timing.getByRole("button", { name: "15 minutes later" }).click();
  await expect.poll(() => storedBlocks(page, id), "one block, moved").toEqual([{ date: "2026-11-10", start: "09:45", end: "10:30" }]);

  await page.keyboard.press("Escape");
  await expect(peek).toBeHidden();
  await page.locator("[data-sonner-toast]", { hasText: `${title} updated` }).getByRole("button", { name: "Undo" }).click();
  await expect.poll(() => storedBlocks(page, id)).toEqual([]);
});

test("a Time blocker moved in its Peek, then left by a link and come back to, shows its new time", async ({ page }) => {
  const title = `Focus hour ${Date.now()}`;
  const { other } = await addChipTask(page, `Linked from ${title}`);
  await inCore(page, async (core, title: string) => void (await core.putDocument({ type: "time_blocker", title, date: "2026-11-10", endDate: "2026-11-10", weekdays: [], start: "08:00", end: "09:00", color: null, active: true, tags: [] })), title);
  await page.locator('[data-col="2026-11-10"]').getByLabel(title, { exact: false }).click();
  const peek = page.getByRole("dialog", { name: title, exact: true });
  const timing = peek.getByRole("region", { name: "Timing" });
  await timing.getByRole("button", { name: "15 minutes later" }).click();
  await expect(timing.getByRole("combobox", { name: "Start" })).toHaveValue("08:15");

  await followAndComeBack(page, page.getByRole("dialog").first(), other);
  await expect(timing.getByRole("combobox", { name: "Start" })).toHaveValue("08:15");
  await timing.getByRole("button", { name: "15 minutes later" }).click();
  await expect
    .poll(() => inCore(page, async (core, title: string) => (await core.documentsOf("time_blocker")).find((d) => d.title === title)?.start, title))
    .toBe("08:30");
});

// --- Complete, and focus after Remove block, in the Time block section (F2, F10) ---

test("a recurring Task's chip on the phone's Week is completed from its Peek: that occurrence is done, the next is not", { tag: "@also-phone" }, async ({ page }) => {
  const title = `Water plants ${Date.now()}`;
  await page.goto("/calendar?view=week&d=2026-11-09");
  await workLocally(page);
  const id = await inCore(
    page,
    async (core, title: string) => (await core.putDocument({ type: "task", title, status: "active", date: null, createdAt: "2026-11-01", completedOn: null, recurrence: { kind: "weekly", weekdays: [2] }, notes: "", tags: [], estimate: 30 })).id as string,
    title,
  );
  await page.locator("[data-focus-key]").filter({ hasText: title }).first().click();
  const timing = page.getByRole("dialog", { name: title, exact: true }).getByRole("region", { name: "Time block" });
  await timing.getByRole("button", { name: "Complete", exact: true }).click();
  const done = () =>
    inCore(
      page,
      async (core, taskId: string) =>
        (await core.documentsOf("task_occurrence")).filter((o) => o.taskId === taskId && o.completedOn).map((o) => o.sourceDate as string),
      id,
    );
  await expect.poll(done).toEqual(["2026-11-10"]);
  await expect(timing.getByRole("button", { name: "Complete", exact: true }), "a done item offers no Complete").toHaveCount(0);

  // The next occurrence, a week on, is still to do.
  await page.keyboard.press("Escape");
  await page.goto("/calendar?view=week&d=2026-11-16");
  await workLocally(page);
  await page.locator("[data-focus-key]").filter({ hasText: title }).first().click();
  const next = page.getByRole("dialog", { name: title, exact: true }).getByRole("region", { name: "Time block" });
  await expect(next.getByRole("button", { name: "Complete", exact: true }), "the next occurrence is not done").toBeVisible();
  expect(await done(), "only the occurrence completed").toEqual(["2026-11-10"]);
});

test("Remove block by keyboard leaves focus inside the Peek", async ({ page }) => {
  const title = `Pay rent ${Date.now()}`;
  await addChipTask(page, title);
  await page.locator("[data-focus-key]").filter({ hasText: title }).first().click();
  const peek = page.getByRole("dialog", { name: title, exact: true });
  const timing = peek.getByRole("region", { name: "Time block" });
  await setTime(timing.getByRole("combobox", { name: "Start" }), "09:30");
  const remove = timing.getByRole("button", { name: "Remove block" });
  await remove.focus();
  await page.keyboard.press("Enter");
  await expect(remove).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'))).toBe(true);
  await expect(timing.getByRole("combobox", { name: "Start" }), "the section stays, so focus goes to its Start").toBeFocused();
});

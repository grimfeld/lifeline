import { expect } from "@playwright/test";
import { test } from "./support/test";
import { openDay, seedJournal, workLocally } from "./support/journal";
import { inCore } from "./support/core";
import { breakDocumentWrites } from "./support/saves";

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

test("a save that fails then works: the line stays while the page isn't saved, Try now saves it, nothing typed is lost", { tag: "@also-phone" }, async ({ page }) => {
  const ids = await seedJournal(page, { days: { "2003-04-08": "Say hello" } });
  await openDay(page, "2003-04-08");
  const text = page.locator(".cm-content");
  const line = page.locator("[data-not-saved]");
  // Announced from a status region mounted from the start, empty until a save fails:
  // one that mounts already filled may never be read out.
  const status = page.locator("[data-save-status]");
  await expect(text).toContainText("Say hello");
  await expect(line).toHaveCount(0);
  await expect(status).toHaveAttribute("role", "status");
  await expect(status).toHaveText("");

  const writes = await breakDocumentWrites(page);
  await text.getByText("Say hello").click();
  await page.keyboard.press("End");
  await page.keyboard.type(" there");
  await expect(line, "the page isn't saved").toBeVisible();
  await expect(status, "said once, from the region already there").toHaveText("Not saved yet. Your words are kept here and Lifeline keeps trying.");
  await expect(line.getByRole("status"), "the visible line isn't a second region").toHaveCount(0);
  const tryNow = line.getByRole("button", { name: "Try now", exact: true });
  await tryNow.click();
  await expect(line, "still failing: the line stays").toBeVisible();
  await expect(text, "Try now keeps the caret").toBeFocused();

  // Ending writing keeps the line: the page still isn't saved.
  await page.keyboard.press("Escape");
  await expect(line).toBeVisible();

  await writes.mend();
  await tryNow.click();
  await expect(line, "saved: the line goes").toHaveCount(0);
  await expect(status).toHaveText("");
  const body = () => inCore(page, async (core, id: string) => (await core.getDocument(id))?.body, ids["2003-04-08"]!);
  await expect.poll(body, { message: "nothing typed is lost" }).toBe("Say hello there");
});

test("a save that fails then recovers by itself, without a touch", async ({ page }) => {
  const ids = await seedJournal(page, { days: { "2003-04-11": "Say hello" } });
  await openDay(page, "2003-04-11");
  const text = page.locator(".cm-content");
  const line = page.locator("[data-not-saved]");
  const writes = await breakDocumentWrites(page);
  await text.getByText("Say hello").click();
  await page.keyboard.press("End");
  await page.keyboard.type(" there");
  await expect(line).toContainText("Lifeline keeps trying");

  // The first try by itself (3 s) fails too: the line stays, and so do the text and its caret.
  await expect.poll(writes.refused, { message: "tried again by itself", timeout: 10_000 }).toBeGreaterThan(1);
  await expect(line).toBeVisible();
  await writes.mend();
  await expect(line, "saved: the line goes").toHaveCount(0, { timeout: 15_000 });
  const body = () => inCore(page, async (core, id: string) => (await core.getDocument(id))?.body, ids["2003-04-11"]!);
  expect(await body()).toBe("Say hello there");

  await expect(text).toBeFocused();
  await page.keyboard.type("!");
  await expect(text, "the caret is where it was").toContainText("Say hello there!");
  await page.keyboard.press("Control+z");
  await expect(text, "undo still undoes typing").not.toContainText("there!");
});

test("leaving a page that isn't saved still tries again", async ({ page }) => {
  const ids = await seedJournal(page, { days: { "2003-04-09": "Say hello" } });
  await openDay(page, "2003-04-09");
  const text = page.locator(".cm-content");
  const writes = await breakDocumentWrites(page);
  await text.getByText("Say hello").click();
  await page.keyboard.press("End");
  await page.keyboard.type(" again");
  await expect(page.locator("[data-not-saved]")).toBeVisible();

  await writes.mend();
  await page.getByRole("button", { name: "Previous day" }).click();
  const body = () => inCore(page, async (core, id: string) => (await core.getDocument(id))?.body, ids["2003-04-09"]!);
  await expect.poll(body).toBe("Say hello again");
});

test("writing in a Peek on a phone: the row's keys and Done answer a tap", { tag: "@phone" }, async ({ page }) => {
  await seedJournal(page, { days: {} });
  await expect(page.locator(".cm-content").first()).toBeVisible();
  const title = `Peek row ${Date.now()}`;
  await inCore(
    page,
    async (core, title: string) => {
      const made = await core.putDocument({ type: "note", title, body: "Say hello" } as never);
      core.openPeek((made as { id: string }).id);
    },
    title,
  );
  const peek = page.getByRole("dialog", { name: title });
  await peek.getByRole("button", { name: "Write", exact: true }).click();
  const text = peek.locator(".cm-content");
  await text.getByText("Say hello").click();
  await page.keyboard.press("End");
  const row = page.getByRole("toolbar", { name: "Markdown actions", exact: true });
  await expect(row).toBeVisible();

  // The row is portalled out of the Peek: a modal sheet leaves the body untappable, but not the row.
  await row.getByRole("button", { name: "Tag", exact: true }).click();
  await expect(text).toContainText("Say hello#");
  await row.getByRole("button", { name: "Done", exact: true }).click();
  await expect(row).toHaveCount(0);
  await expect(text).not.toBeFocused();
});

test("leaving a page whose save still fails says so: there is no line left to show it", async ({ page }) => {
  await seedJournal(page, { days: { "2003-04-10": "Say hello" } });
  await openDay(page, "2003-04-10");
  const text = page.locator(".cm-content");
  await breakDocumentWrites(page);
  await text.getByText("Say hello").click();
  await page.keyboard.press("End");
  await page.keyboard.type(" lost");
  await expect(page.locator("[data-not-saved]")).toBeVisible();
  await expect(page.getByText(/^Couldn’t save/), "the line says it while the page is open").toHaveCount(0);

  await page.getByRole("button", { name: "Previous day" }).click();
  await expect(page.getByText(/^Couldn’t save — The disk is full/)).toBeVisible();
});

test("in a Manuscript's Focus, the first Esc ends writing and the second leaves Focus", async ({ page }) => {
  await seedJournal(page, { days: {} });
  const id = await inCore(page, async (core, title: string) => ((await core.putDocument({ type: "manuscript", title, body: "Once upon a time" } as never)) as { id: string }).id, `Esc twice ${Date.now()}`);
  await page.goto(`/app/manuscripts/m/${id}`);
  await workLocally(page);
  await page.getByRole("button", { name: "Focus", exact: true }).click();
  const leave = page.getByRole("button", { name: "Leave focus", exact: true });
  await expect(leave).toBeVisible();

  const text = page.locator(".cm-content");
  await text.getByText("Once upon a time").click();
  const row = page.getByRole("toolbar", { name: "Markdown actions", exact: true });
  await expect(row).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(row).toHaveCount(0);
  await expect(leave, "the first Esc only ends writing").toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Focus", exact: true }), "the second leaves Focus").toBeVisible();
});

test("a body longer than its page: the row, the Not saved yet line and the text being written stay in sight", { tag: "@also-phone" }, async ({ page }) => {
  await seedJournal(page, { days: {} });
  // A Person's page scrolls as a whole: its editor grows with the text rather than scrolling it.
  const body = Array.from({ length: 80 }, (_, i) => `Line ${i + 1}`).join("\n");
  const id = await inCore(page, async (core, a: { title: string; body: string }) => ((await core.putDocument({ type: "contacts_person", ...a } as never)) as { id: string }).id, { title: `Long body ${Date.now()}`, body });
  await page.goto(`/app/people/person/${id}`);
  await workLocally(page);
  const text = page.locator(".cm-content");
  await text.getByText("Line 5", { exact: true }).click();
  await page.keyboard.press("End");
  await page.keyboard.type(" and more");
  const row = page.getByRole("toolbar", { name: "Markdown actions", exact: true });
  const written = text.locator(".cm-activeLine");
  await expect(written).toHaveText("Line 5 and more");
  await expect(row).toBeInViewport({ ratio: 1 });
  await expect(written).toBeInViewport({ ratio: 1 });

  await breakDocumentWrites(page);
  await page.keyboard.press("Control+End");
  await page.keyboard.type(" the end");
  const line = page.locator("[data-not-saved]");
  await expect(line).toBeInViewport({ ratio: 1 });
  await expect(row).toBeInViewport({ ratio: 1 });
  await expect(written).toHaveText("Line 80 the end");
  await expect(written).toBeInViewport({ ratio: 1 });
  const [at, over] = [await written.boundingBox(), await line.boundingBox()];
  expect(at!.y + at!.height, "the line being written is above what sits over the text").toBeLessThanOrEqual(over!.y);
});

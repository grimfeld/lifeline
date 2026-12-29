import { expect, type Locator } from "@playwright/test";
import { test } from "./support/test";
import { inCore } from "./support/core";
import { workLocally } from "./support/journal";

/**
 * Manuscript reads and writes in a serif in Focus and in the Outtakes (ADR 0068), though the editor
 * and Markdown draw with the reading font a theme may set (#885), which is sans in Lifeline's.
 */

const fontOf = (el: Locator) => el.evaluate((node) => getComputedStyle(node).fontFamily);

test("Focus mode and the Outtakes keep the serif reading font", async ({ page }) => {
  await page.goto("/app/manuscripts");
  await workLocally(page);
  const ids = await inCore(
    page,
    async (core, t: string) => {
      const m = await core.createDocument({ type: "manuscript", title: t, fields: { form: "novel", status: "draft" } });
      const c = await core.createDocument({ type: "chapter", title: "One", folder: `Manuscripts/${t}`, body: "The lake was still.", fields: { manuscriptId: m.id, position: 1, status: "draft" } });
      await core.createDocument({ type: "outtake", title: "", body: "A passage cut away.", fields: { manuscriptId: m.id, chapterId: c.id, cutAt: "2001-02-18T10:00:00.000Z" } });
      return { manuscript: m.id, chapter: c.id };
    },
    `Serif ${Date.now()}`,
  );

  await page.goto(`/app/manuscripts/m/${ids.manuscript}?c=outtakes`);
  await workLocally(page);
  await expect.poll(() => fontOf(page.locator(".prose-note").getByText("A passage cut away."))).toContain("Georgia");

  await page.goto(`/app/manuscripts/m/${ids.manuscript}?c=${ids.chapter}`);
  await workLocally(page);
  const text = page.locator(".cm-content, .prose-note").getByText("The lake was still.");
  await expect(text).toBeVisible();
  await page.getByRole("button", { name: "Focus", exact: true }).click();
  await expect(page.getByRole("button", { name: "Leave focus" })).toBeVisible();
  await expect.poll(() => fontOf(text)).toContain("Georgia");
});

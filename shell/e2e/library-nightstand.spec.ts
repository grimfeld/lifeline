import { expect, type Page } from "@playwright/test";
import { test } from "./support/test";
import { inCore } from "./support/core";

/**
 * The Library's Nightstand (#800): each work on a plank has one main button,
 * and for a manga in progress it marks the next chapter, as "+1" does. Which
 * button each work gets (Got it, Start, Finish, none) is a component test
 * (`apps/library/src/components/Nightstand.test.tsx`).
 */

async function workLocally(page: Page) {
  const local = page.getByRole("button", { name: "Work locally" });
  await local.waitFor({ timeout: 3000 }).then(() => local.click(), () => {});
}

const partsRead = (page: Page, id: string) =>
  inCore(page, async (core, workId: string) => (await core.documentsWhere<import("@lifeline/parts").Part>("library_part", "work", workId)).filter((p) => p.readOn).map((p) => p.number), id);

test("Library: the next chapter is marked from the Nightstand", { tag: "@also-phone" }, async ({ page }) => {
  await page.goto("/app/library");
  await workLocally(page);
  const title = `Vinland Saga ${Date.now()}`;
  await expect.poll(() => inCore(page, async (core) => !!core.documentType("manga"), undefined)).toBe(true);
  const id = await inCore(
    page,
    async (core, t: string) =>
      (await core.putDocument({ type: "manga", title: t, body: "", authors: [], engagement: "IN_PROGRESS", acquisition: "OWNED", addedOn: "2026-01-01", startedOn: "2026-11-01", slot: 1, slottedOn: "2026-11-01", partsTracked: true, size: 18, caughtUpPart: 11 })).id as string,
    title,
  );

  const work = page.getByRole("region", { name: "Manga on the Nightstand" }).getByRole("listitem").filter({ has: page.getByRole("button", { name: `Open ${title}`, exact: true }) });
  await work.getByRole("button", { name: "Chapter 12", exact: true }).click();
  await expect(work.getByRole("button", { name: "Chapter 13", exact: true })).toBeVisible();
  await expect.poll(() => partsRead(page, id)).toEqual([12]);
});

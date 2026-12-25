import { expect } from "@playwright/test";
import { test } from "./support/test";
import { inCore } from "./support/core";

/**
 * A Playlist opens from the Cinema's row in place of the page (#812). Its moves,
 * numbering and empty message are component tests (`CinemaScreen.test.tsx`).
 */
test("a playlist opens from the Cinema, moves a work, and Back returns to the page", async ({ page }) => {
  await page.goto("/app/cinema");
  const local = page.getByRole("button", { name: "Work locally" });
  await local.waitFor({ timeout: 3000 }).then(() => local.click(), () => {});

  const stamp = Date.now();
  const first = `Alien ${stamp}`;
  const second = `Brazil ${stamp}`;
  const title = `Rainy Sunday ${stamp}`;
  await expect.poll(() => inCore(page, async (core, t: string) => !!core.documentType(t), "cinema_playlist")).toBe(true);
  await inCore(
    page,
    async (core, a: { works: string[]; title: string }) => {
      const workIds: string[] = [];
      for (const work of a.works) workIds.push((await core.putDocument({ type: "movie", title: work, body: "", engagement: "UNSTARTED", addedOn: "2026-01-01" })).id);
      await core.putDocument({ type: "cinema_playlist", title: a.title, body: "For the sofa.", ranked: true, workIds });
    },
    { works: [first, second], title },
  );

  await page.getByRole("button", { name: `Open the playlist ${title}`, exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: title, exact: true })).toBeVisible();
  const works = page.locator("[data-playlist-work]");
  await expect(works).toContainText([first, second]);

  await works.first().getByRole("button", { name: "Move down", exact: true }).click();
  await expect(works).toContainText([second, first]);

  await page.getByRole("button", { name: "Back", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Cinema", exact: true })).toBeVisible();
});

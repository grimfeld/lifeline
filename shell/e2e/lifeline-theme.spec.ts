import { expect, type Locator, type Page } from "@playwright/test";
import { test } from "./support/test";

/**
 * Lifeline's light (#850, ADR 0143): chosen in Settings' Theme, saved in the
 * Workspace, so it holds after a reload, which opens in light with no dark
 * flash first; a dialog opened then is light too. The choice, its save, Match
 * my device and the first-paint script are unit tests (`shell/src/theme/`,
 * `shell/src/settings/ThemeSection.test.tsx`).
 */

async function workLocally(page: Page) {
  const local = page.getByRole("button", { name: "Work locally" });
  await local.waitFor({ timeout: 3000 }).then(() => local.click(), () => {});
}

/** The light or dark an element wears: its nearest choice, and the page colour it draws with. */
const wears = (el: Locator) =>
  el.evaluate((node) => ({
    scheme: node.closest(".light, .dark")?.classList.contains("light") ? "light" : "dark",
    background: getComputedStyle(node).getPropertyValue("--background").trim(),
  }));

test("Light, chosen in Settings, holds after a reload with no dark flash, and dresses a dialog", async ({ page }) => {
  await page.goto("/settings");
  await workLocally(page);
  const dark = page.getByRole("radio", { name: "Dark", exact: true });
  const light = page.getByRole("radio", { name: "Light", exact: true });
  await expect(dark).toBeChecked();
  await expect(page.locator("html")).toHaveClass("dark");
  const darkPage = (await wears(dark)).background;

  await light.click();
  await expect(light).toBeChecked();
  await expect(page.locator("html")).toHaveClass("light");
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute("content", "#ffffff");
  await expect.poll(async () => (await wears(light)).scheme).toBe("light");

  // From the moment the app has somewhere to draw, note every light or dark the page and its themed areas wear.
  await page.addInitScript(() => {
    const seen: string[] = ((window as unknown as { seenSchemes: string[] }).seenSchemes = []);
    const note = () => {
      if (!document.getElementById("root")) return;
      seen.push(document.documentElement.className);
      if (document.querySelector("[data-theme].dark")) seen.push("a dark area");
    };
    new MutationObserver(note).observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
  });
  await page.reload();
  await workLocally(page);
  await expect(page.getByRole("radio", { name: "Light", exact: true })).toBeChecked();
  const seen = await page.evaluate(() => (window as unknown as { seenSchemes: string[] }).seenSchemes);
  expect(seen.length).toBeGreaterThan(0);
  expect(new Set(seen)).toEqual(new Set(["light"]));

  await page.getByRole("button", { name: "New workspace" }).click();
  const dialog = page.getByRole("dialog", { name: "New workspace" });
  await expect(dialog).toBeVisible();
  const worn = await wears(dialog);
  expect(worn.scheme).toBe("light");
  expect(worn.background).not.toBe(darkPage);
});

import type { Page } from "@playwright/test";

/** What both Demo specs share (README.md, "The Demo"). */

export const WIDTHS = [
  { name: "phone", viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true },
  { name: "desktop", viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false },
] as const;

/** A browser that has never opened the Demo: the app seeds the life on first open. */
export const EMPTY = { cookies: [], origins: [] };

/**
 * The wait for the life behind the first screen to be written: about ten
 * seconds here, but two to three times that on a 2-core CI runner.
 */
export const WRITTEN = process.env.CI ? 70_000 : 40_000;

/** The line the shell shows while the rest of the Demo life is written behind the first screen. */
export function filling(page: Page) {
  return page.getByRole("status").filter({ hasText: /^Filling in the rest of the Demo/ });
}

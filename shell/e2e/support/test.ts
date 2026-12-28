import { test as base } from "@playwright/test";

/**
 * The suite's `test`: every page load starts a new desk (ADR 0133), so a
 * `page.goto` lands as the one maximised Window, as a whole page did before
 * the Hub — not as one more Window beside the last test step's. `hub.spec.ts`
 * and `demo-interrupted.spec.ts` keep the saved layout: it is what they test.
 */
export const test = base.extend({
  page: async ({ page }, use) => {
    await page.addInitScript(() => {
      // The desk is the page's own: an embedded frame (a Web link's preview, whose page may not
      // load and then may not read storage at all) has none to clear.
      if (window !== window.top) return;
      for (const key of Object.keys(localStorage)) if (key.startsWith("lifeline:windows:")) localStorage.removeItem(key);
    });
    await use(page);
  },
});

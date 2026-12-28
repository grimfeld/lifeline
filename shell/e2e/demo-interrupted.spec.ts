import { expect, test, type Page } from "@playwright/test";

/**
 * A first open of the Demo cut short (#877): the reload erases the
 * half-written life and seeds it again, and every place this browser remembers
 * must still lead somewhere. Run by the `demo` project (README.md, "The Demo").
 *
 * Playwright's own `test`, not `./support/test`: that one clears the saved
 * Windows on every load, and they are what broke.
 */
const WIDTHS = [
  { name: "phone", viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true },
  { name: "desktop", viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false },
] as const;

const EMPTY = { cookies: [], origins: [] };
/** As in demo.spec.ts: how long the rest of the life may take to write, and a case that has it written twice. */
const WRITTEN = process.env.CI ? 70_000 : 40_000;
const TWICE = process.env.CI ? 180_000 : 120_000;

const filling = (page: Page) => page.getByRole("status").filter({ hasText: /^Filling in the rest of the Demo/ });
const loading = (page: Page) => page.getByRole("status").filter({ hasText: /^Loading…$/ });
const home = (page: Page) => page.getByRole("heading", { name: "Home", exact: true });
const hub = (page: Page) => page.getByRole("navigation", { name: "Hub" });
/** The place in view: on the desk its Window, never one covered behind it. */
const place = (page: Page, isMobile: boolean, name: string) =>
  isMobile ? page.locator("main").first() : page.getByRole("region", { name, exact: true });

/**
 * Keeps the first life from ever being finished, so a reload interrupts it
 * however fast the machine writes. `loading` holds it before the first
 * screen; `filling` lets it all be written but the marker that says so. Only
 * until `interrupt`: the life written after it is left alone.
 */
async function neverFinish(page: Page, at: "loading" | "filling"): Promise<void> {
  await page.addInitScript((stage) => {
    if (window !== window.top || sessionStorage.getItem("interrupted")) return;
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (this: IDBObjectStore, value: { key?: string; value?: string }, ...key: [IDBValidKey?]) {
      if (this.name !== "_meta" || value.key !== "demo:seeded") return put.call(this, value, ...key);
      if (stage === "loading") {
        // A write transaction kept busy: every later one on the Documents waits behind it.
        const held = this.transaction.db.transaction("documents", "readwrite").objectStore("documents");
        const spin = () => void (held.count().onsuccess = spin);
        spin();
      }
      return put.call(this, { ...value, value: "seeding" }, ...key);
    };
  }, at);
}

/** Reload over the unfinished life. */
async function interrupt(page: Page): Promise<void> {
  await page.evaluate(() => sessionStorage.setItem("interrupted", "1"));
  await page.reload();
}

/** Wait until a life is written whole, the second time round included: its marker holds the visit day. */
async function written(page: Page): Promise<void> {
  const marker = () =>
    page
      .evaluate(async () => {
        // Never make one that isn't there: the app would find it empty.
        const [found] = (await indexedDB.databases()).filter((d) => d.name === "lifeline");
        if (!found) return "";
        return new Promise<string>((resolve) => {
          const req = indexedDB.open("lifeline");
          req.onupgradeneeded = () => req.transaction!.abort();
          req.onerror = () => resolve("");
          req.onsuccess = () => {
            const db = req.result;
            const get = db.transaction("_meta").objectStore("_meta").get("demo:seeded");
            get.onsuccess = () => (db.close(), resolve((get.result as { value?: string } | undefined)?.value ?? ""));
          };
        });
      })
      .catch(() => ""); // The app reloads itself once it has erased the half-written life.
  await expect.poll(marker, { timeout: WRITTEN }).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  await expect(filling(page)).toHaveCount(0);
}

/** Go to a place as a visitor does: by the Hub, on a phone through its grid. */
async function go(page: Page, isMobile: boolean, name: string): Promise<void> {
  if (isMobile) await page.locator("nav").getByRole("button", { name: "Hub", exact: true }).click();
  await (isMobile ? page.locator("main") : hub(page)).getByRole("link", { name: new RegExp(`^${name}`) }).click();
}

/** Home, by the way that broke: on the desk the Screens Window, where it stands; on a phone the Phone bar. */
async function goHome(page: Page, isMobile: boolean): Promise<void> {
  if (isMobile) await page.locator("nav").getByRole("button", { name: "Home", exact: true }).click();
  else await go(page, isMobile, "Screens");
}

async function expectHome(page: Page, isMobile: boolean): Promise<void> {
  await expect(page.getByText("Screen not found.")).toHaveCount(0);
  await expect(home(page)).toBeVisible();
  await expect(place(page, isMobile, "Screens").getByText(/^Team huddle with Sam/).first()).toBeVisible();
}

/** Home, the Calendar and Money each show the life, once. */
async function expectWhole(page: Page, isMobile: boolean): Promise<void> {
  await go(page, isMobile, "Calendar");
  await expect(place(page, isMobile, "Calendar").getByText(/Team huddle with Sam/).first()).toBeAttached();
  await go(page, isMobile, "Money");
  await expect(place(page, isMobile, "Money").getByText("What's left", { exact: true })).toHaveCount(1);
  await expect(place(page, isMobile, "Money").getByText("Groceries").first()).toBeVisible();
  await goHome(page, isMobile);
  await expectHome(page, isMobile);
}

/** How many Documents and Screens the store holds: a life seeded on top of another has more. */
async function count(page: Page): Promise<{ documents: number; screens: number }> {
  return page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const req = indexedDB.open("lifeline");
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const tx = req.result.transaction(["documents", "screens"]);
          const documents = tx.objectStore("documents").count();
          const screens = tx.objectStore("screens").count();
          tx.oncomplete = () => (req.result.close(), resolve({ documents: documents.result, screens: screens.result }));
        };
      }),
  );
}

for (const w of WIDTHS) {
  test.describe(`A Demo cut short at ${w.name} width`, () => {
    test.use({ viewport: w.viewport, isMobile: w.isMobile, hasTouch: w.hasTouch });

    test.describe("from an empty store", () => {
      test.use({ storageState: EMPTY });
      test.describe.configure({ timeout: TWICE });

      test("before the first screen: Home opens on the life written after it", async ({ page }) => {
        await neverFinish(page, "loading");
        await page.goto("/");
        await expect(loading(page)).toBeVisible();
        await interrupt(page);
        await written(page);
        await expectHome(page, w.isMobile);
        await expectWhole(page, w.isMobile);
      });

      test("on Home, just shown: the same address is still Home, and after another reload", async ({ page }) => {
        await neverFinish(page, "filling");
        await page.goto("/");
        await expect(home(page)).toBeVisible();
        await interrupt(page);
        await expectHome(page, w.isMobile);
        await written(page);
        await expectHome(page, w.isMobile);
        await page.reload();
        await expectHome(page, w.isMobile);
        await expectWhole(page, w.isMobile);
      });

      test("on Money, after the Calendar: the places left open still open, and Back reaches Home", async ({ page }) => {
        await neverFinish(page, "filling");
        await page.goto("/");
        await expect(home(page)).toBeVisible();
        await go(page, w.isMobile, "Calendar");
        await expect(page).toHaveURL(/\/calendar/);
        await go(page, w.isMobile, "Money");
        await expect(page).toHaveURL(/\/module\/money/);
        await interrupt(page);
        await written(page);
        await expect(page).toHaveURL(/\/module\/money/);
        // Back to the address Home had before the reload, and forward again. The phone went by its Hub each time.
        const steps = w.isMobile ? 4 : 2;
        for (let i = 0; i < steps; i++) await page.goBack();
        await expectHome(page, w.isMobile);
        for (let i = 0; i < steps; i++) await page.goForward();
        await expect(page).toHaveURL(/\/module\/money/);
        await goHome(page, w.isMobile);
        await expectHome(page, w.isMobile);
        await expectWhole(page, w.isMobile);
        await page.reload();
        await expectHome(page, w.isMobile);
      });

      test("on a work's page, all written but the marker: its Module opens instead, and nothing is doubled", async ({ page }) => {
        await neverFinish(page, "filling");
        await page.goto("/");
        await expect(home(page)).toBeVisible();
        await expect(filling(page)).toHaveCount(0, { timeout: WRITTEN });
        const whole = await count(page);
        // Inside the app, never a goto: that would be the interruption.
        if (w.isMobile)
          await page.evaluate(() => {
            history.pushState(null, "", "/app/cinema");
            dispatchEvent(new PopStateEvent("popstate"));
          });
        else {
          // The desk has Windows, which a pushed URL doesn't move.
          await go(page, w.isMobile, "Culture");
          await place(page, w.isMobile, "Culture").getByRole("link", { name: "Cinema", exact: true }).first().click();
        }
        await place(page, w.isMobile, "Culture").getByRole("button", { name: "Open Derry Girls" }).first().click();
        await expect(page).toHaveURL(/\/app\/cinema\/works\//);
        await interrupt(page);
        await expect(page).toHaveURL(/\/module\/culture/);
        await written(page);
        expect(await count(page)).toEqual(whole);
        await goHome(page, w.isMobile);
        await expectHome(page, w.isMobile);
      });
    });

    // From the life demo.setup.ts seeded: what this browser remembers is made to name an erased
    // Home, as the Demo left it before #877 was fixed.
    test("one already left broken is repaired on its next open, its Windows kept", async ({ page }) => {
      const erased = "/screen/3bmga4udyijwdma";
      await page.goto("/calendar");
      await expect(place(page, w.isMobile, "Calendar")).toBeVisible();
      await go(page, w.isMobile, "Money");
      // Remembered before it is changed, or the app's own write lands on top.
      const remembers = (key: string) => page.evaluate((k) => Object.keys(localStorage).some((x) => x.startsWith(k) && localStorage.getItem(x)!.includes("/module/money")), key);
      await expect.poll(() => remembers("lifeline:last:")).toBe(true);
      if (!w.isMobile) await expect.poll(() => remembers("lifeline:windows:")).toBe(true);
      await page.evaluate((route) => {
        const box = { x: 0.2, y: 0.2, w: 0.6, h: 0.6 };
        const screens = { id: "screens:1", target: "screens", route, box, mode: "maximised", restore: box };
        for (const key of Object.keys(localStorage)) {
          if (key.startsWith("lifeline:last:")) localStorage.setItem(key, route);
          if (!key.startsWith("lifeline:windows:")) continue;
          const layout = JSON.parse(localStorage.getItem(key)!) as { windows: { target: string }[] };
          layout.windows = [screens, ...layout.windows.filter((x) => x.target !== "screens")];
          localStorage.setItem(key, JSON.stringify(layout));
        }
      }, erased);
      // At the root, as a visitor coming back; then at the dead address itself.
      await page.goto("/");
      if (!w.isMobile) {
        for (const name of ["Screens", "Calendar", "Money"]) await expect(page.getByRole("region", { name, exact: true })).toBeAttached();
        await goHome(page, w.isMobile);
      }
      await expectHome(page, w.isMobile);
      await page.goto(erased);
      await expectHome(page, w.isMobile);
      await page.reload();
      await expectHome(page, w.isMobile);
    });
  });
}

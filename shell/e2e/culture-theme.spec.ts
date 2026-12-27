import { expect, type Locator, type Page } from "@playwright/test";
import { test } from "./support/test";
import { inCore } from "./support/core";

/**
 * Culture's theme (#849, ADR 0143): chosen in Culture's Settings, saved in the
 * Workspace, so it holds after a reload; a Peek opened from one of Now's Cards
 * wears it, and so do Culture's places on the desk and in the Phone dock. The
 * choice, its save and the theme's contrast are unit tests
 * (`shell/src/modules/culture/`).
 */

async function workLocally(page: Page) {
  const local = page.getByRole("button", { name: "Work locally" });
  await local.waitFor({ timeout: 3000 }).then(() => local.click(), () => {});
}

/** The theme an element wears (its nearest `data-theme`) and the page colour it draws with there. */
const wears = (el: Locator) =>
  el.evaluate((node) => {
    const area = node.closest("[data-theme]");
    return { theme: area?.getAttribute("data-theme") ?? null, background: area ? getComputedStyle(area).getPropertyValue("--background").trim() : "" };
  });

const CULTURE = { theme: "culture", background: "#121316" };

/** Whether Culture's own text font is known to the page: it is added only once the theme is worn. */
const hasCultureFont = (page: Page) => page.evaluate(() => [...document.fonts].some((f) => f.family.includes("Instrument Sans")));

test("Culture's theme, chosen in its Settings, holds after a reload and dresses a Peek opened from a Now Card", async ({ page }) => {
  await page.goto("/module/culture/settings");
  await workLocally(page);
  const lifeline = page.getByRole("radio", { name: "Lifeline's theme", exact: true });
  const culture = page.getByRole("radio", { name: "Culture's theme", exact: true });
  await expect(lifeline).toBeChecked();
  expect((await wears(lifeline)).theme).toBe("lifeline");
  expect(await hasCultureFont(page)).toBe(false);

  await culture.click();
  await expect(culture).toBeChecked();
  await expect.poll(() => wears(culture)).toEqual(CULTURE);
  await expect.poll(() => hasCultureFont(page)).toBe(true);

  await page.reload();
  await workLocally(page);
  await expect(page.getByRole("radio", { name: "Culture's theme", exact: true })).toBeChecked();

  // A film waiting, in Now's To watch Card: its Peek carries the theme.
  await expect.poll(() => inCore(page, async (core) => !!core.documentType("movie"), null)).toBe(true);
  const title = `Stalker ${Date.now()}`;
  await inCore(
    page,
    async (core, t: string) => core.putDocument({ type: "movie", title: t, body: "", engagement: "UNSTARTED", acquisition: "WANTED", addedOn: "2099-01-01" }),
    title,
  );
  await page.getByRole("link", { name: "Now", exact: true }).click();
  // The row's button, named by its title first; its Start button names it after the verb.
  await page.getByRole("button", { name: new RegExp(`^${title}`) }).click();
  const peek = page.getByRole("dialog", { name: title });
  await expect(peek).toBeVisible();
  expect(await wears(peek)).toEqual(CULTURE);
});

test("Culture's places, Settings last, wear its theme on the desk and in the Phone dock", { tag: "@also-phone" }, async ({ page }) => {
  await page.goto("/module/culture");
  await workLocally(page);
  await inCore(page, async (core) => core.saveModuleTheme("culture", "culture"), null);

  // The places as this width shows them: the sidebar on the desk, the Phone dock's row on a phone.
  const settings = page.locator("a[href='/module/culture/settings']").filter({ visible: true });
  await expect(settings).toHaveText("Settings");
  await expect(settings.locator("xpath=preceding-sibling::a")).toHaveCount(6);
  await expect(settings.locator("xpath=following-sibling::a")).toHaveCount(0);
  // The link and the row behind it, which on a phone is the dock's.
  await expect.poll(() => wears(settings)).toEqual(CULTURE);
  await expect.poll(() => wears(settings.locator("xpath=.."))).toEqual(CULTURE);
  await settings.click();
  await expect(page.getByRole("radio", { name: "Culture's theme", exact: true })).toBeChecked();
});

/** How a title is set: its font's first family, size and weight. */
const type = (el: Locator) =>
  el.evaluate((node) => {
    const style = getComputedStyle(node);
    return { font: style.fontFamily.split(",")[0]!.replace(/["']/g, ""), size: style.fontSize, weight: style.fontWeight };
  });

const geist = (size: string) => ({ font: "Geist Variable", size, weight: "600" });
const bricolage = (size: string) => ({ font: "Bricolage Grotesque Variable", size, weight: "700" });

test("Culture's titles keep today's type on Lifeline's theme, and take Culture's on its own", async ({ page }) => {
  await page.goto("/module/culture");
  await workLocally(page);
  await expect.poll(() => inCore(page, async (core) => !!core.documentType("movie") && !!core.documentType("author"), null)).toBe(true);
  const stamp = Date.now();
  const names = { author: `Ursula ${stamp}`, film: `Stalker ${stamp}`, show: `Blue ${stamp}` };
  const ids = await inCore(
    page,
    async (core, n: typeof names) => ({
      author: (await core.putDocument({ type: "author", title: n.author, body: "" })).id,
      film: (await core.putDocument({ type: "movie", title: n.film, body: "", engagement: "IN_PROGRESS", acquisition: "OWNED", addedOn: "2026-01-01", startedOn: "2026-01-02" })).id,
      show: (await core.putDocument({ type: "exhibition", title: n.show, body: "", state: "PREP" })).id,
    }),
    names,
  );

  /**
   * Each page of Culture's, by its title and the size Lifeline's theme draws it at. Now and the
   * shelves open from Culture's places, as a person goes from one to the next (a page load each
   * left the case too little of its time); a work's, an author's and an Exhibition's pages by
   * their address.
   */
  const place = (path: string) => page.getByRole("navigation").locator(`a[href='${path}']`).filter({ visible: true });
  const shelves: [path: string, title: string, lifeline: string][] = [
    ["/app/library", "Library", "24px"],
    ["/app/cinema", "Cinema", "24px"],
    ["/app/discotheque", "Discotheque", "24px"],
    ["/app/arcade", "Arcade", "24px"],
    ["/app/museum", "Museum", "18px"],
  ];
  const pages: [path: string, title: string, lifeline: string][] = [
    [`/app/library/authors/${ids.author}`, names.author, "24px"],
    [`/app/museum/e/${ids.show}`, names.show, "18px"],
    [`/app/cinema/works/${ids.film}`, names.film, "20px"],
  ];
  const title = (name: string) => page.getByRole("heading", { level: 1, name, exact: true });
  const each = async (expected: (lifeline: string) => ReturnType<typeof geist>, stage: ReturnType<typeof geist>) => {
    await page.getByRole("link", { name: "Now", exact: true }).click();
    await expect.poll(() => type(page.getByRole("region", { name: "In progress" }).getByRole("heading", { level: 2, name: names.film, exact: true }))).toEqual(stage);
    for (const [path, name, lifeline] of shelves) {
      await place(path).click();
      await expect.poll(() => type(title(name)), name).toEqual(expected(lifeline));
    }
    for (const [path, name, lifeline] of pages) {
      await page.goto(path);
      await workLocally(page);
      await expect.poll(() => type(title(name)), path).toEqual(expected(lifeline));
    }
  };

  await each(geist, geist("24px"));
  await inCore(page, async (core) => core.saveModuleTheme("culture", "culture"), null);
  // At this width the stage's container is under 1200px wide: its other sizes are the kit's CSS test.
  await each(() => bricolage("32px"), bricolage("38px"));
});

/** The colour an element draws `property` in, as the browser computes it. */
const paint = (el: Locator, property: "color" | "backgroundColor") => el.evaluate((node, p) => getComputedStyle(node)[p], property);

/** The page's elements in order, each by its tag and role: what a theme must not change. */
const outline = (page: Page) =>
  page.locator("main").evaluate((main) => [...main.querySelectorAll("*")].map((el) => `${el.tagName}${el.getAttribute("role") ? `[${el.getAttribute("role")}]` : ""}`));

test("the heart and the stars keep today's colours on Lifeline's theme and take Culture's on its own, over the same elements", async ({ page }) => {
  await page.goto("/app/cinema");
  await workLocally(page);
  await expect.poll(() => inCore(page, async (core) => !!core.documentType("movie") && !!core.documentType("music"), null)).toBe(true);
  const stamp = Date.now();
  await inCore(
    page,
    async (core, t: string) => {
      for (const type of ["movie", "music"]) await core.putDocument({ type, title: t, body: "", engagement: "DONE", addedOn: "2099-01-01", liked: true, rating: 4 });
    },
    `Liked ${stamp}`,
  );

  const media = [
    { path: "/app/cinema", title: "Cinema" },
    { path: "/app/discotheque", title: "Discotheque" },
  ];
  const each = async (colours: { chip: string; chipText: string; heart: string; stars: string }) => {
    const outlines: string[][] = [];
    for (const { path, title } of media) {
      await page.goto(path);
      await workLocally(page);
      await expect(page.getByRole("heading", { level: 1, name: title, exact: true })).toBeVisible();
      const tile = page.locator("article", { hasText: `Liked ${stamp}` });
      await expect(tile).toBeVisible();
      await expect.poll(() => paint(tile.getByRole("button", { name: "Liked — click to unlike" }), "color"), path).toBe(colours.heart);
      await expect.poll(() => paint(tile.getByRole("img", { name: "4 stars" }), "color"), path).toBe(colours.stars);
      const chip = page.getByRole("button", { name: /^Liked( \d+)?$/ });
      await chip.click();
      await expect(chip).toHaveAttribute("aria-pressed", "true");
      await expect.poll(() => paint(chip, "backgroundColor"), path).toBe(colours.chip);
      await expect.poll(() => paint(chip, "color"), path).toBe(colours.chipText);
      outlines.push(await outline(page));
    }
    return outlines;
  };

  // Lifeline's theme, dark or light as the browser runs it: rose-500, and the red and yellow slots on a tile.
  const dark = await page.evaluate(() => document.documentElement.classList.contains("dark"));
  const lifeline = await each({ chip: "oklch(0.645 0.246 16.439)", chipText: "rgb(255, 255, 255)", heart: dark ? "rgb(230, 103, 103)" : "rgb(213, 59, 61)", stars: dark ? "rgb(201, 133, 0)" : "rgb(171, 99, 0)" });
  await inCore(page, async (core) => core.saveModuleTheme("culture", "culture"), null);
  const culture = await each({ chip: "rgb(255, 107, 107)", chipText: "rgb(20, 23, 10)", heart: "rgb(255, 107, 107)", stars: "rgb(255, 197, 61)" });
  expect(culture).toEqual(lifeline);
});

import { expect, type Page } from "@playwright/test";
import { dayStrip } from "./support/journal";
import { test } from "./support/test";
import AxeBuilder from "@axe-core/playwright";
import { encodeHandoff } from "@lifeline/handoff";
import { CORE_URL, LONG_WORD, longText } from "./support/seed";
import { inCore, type Core } from "./support/core";
import { breakDocumentWrites } from "./support/saves";
import { openPalette } from "./support/palette";
import { expectNoBrokenLayout, layoutProblems } from "./support/layout";
import { selectText } from "./support/selection";
import { datePickerLabelled, dayFromToday, openCalendar, showPhoneFilters } from "./support/date-picker";

/**
 * Every screen of the app, at phone and desktop width (the `mobile` and
 * `desktop` projects), over a store filled with very long content: nothing
 * may spill out of its box, be cut off without an ellipsis, or make a box
 * scroll sideways that is not meant to.
 *
 * The rule (CODING_STANDARDS.md § Long content): a new screen gets a row here. The last test fails
 * when a registered screen, Module page, Surface or Calendar view has none.
 */
interface ScreenCase {
  name: string;
  /** Route; a `:id` is filled with the first Document of `type`. */
  path: string;
  type?: string;
  /** Other route parameters, filled as given (`{ key: "2026-W42" }` for `:key`). */
  params?: Record<string, string>;
  /** What to do once the screen is open, before it is checked — open a dialog. */
  afterOpen?: (page: Page) => Promise<void>;
  /** Check the page in Culture's theme: set on the rows generated for Culture's pages (`CULTURE_PAGE`). */
  cultureTheme?: boolean;
  /** Check the page in the Journal's theme: set on the rows generated for the Journal's pages (`JOURNAL_PAGE`). */
  journalTheme?: boolean;
  /** Check the page in one of Money's looks (its theme id), and its text contrast; at the desk in a Window and on a full screen: set on the rows generated for Money's pages (`MONEY_PAGE`). */
  moneyLook?: string;
  /** Check the page in Lifeline's light (#850), and its text contrast: set on the rows generated with `SCREENS_LIGHT=1`, and on Culture's in its theme in light. */
  light?: boolean;
}

/** Museum's Exhibitions: a very long name keeps room to be read beside its state, counts and buttons. */
async function museumExhibitions(page: Page) {
  await workLocally(page);
  if ((page.viewportSize()?.width ?? 0) < 768) {
    await page.getByRole("combobox").first().click();
    await page.getByRole("option", { name: "Exhibitions" }).click();
  } else await page.getByRole("tab", { name: "Exhibitions" }).click();
  const title = page.getByRole("tabpanel").getByRole("listitem").first().getByRole("button").first().locator("span").first();
  await expect(title).toBeVisible();
  expect((await title.boundingBox())!.width).toBeGreaterThan(100);
}

/**
 * Money's Look up with the longest amounts a Workspace could hold: a net worth, a
 * month's spending and a Pocket overspent by billions. Each figure stays whole on
 * one line beside its place's name, which gives way instead (ADR 0065).
 */
async function lookUpLongest(page: Page) {
  await workLocally(page);
  await page.evaluate(async (coreUrl) => {
    const core = await import(/* @vite-ignore */ coreUrl);
    const today = core.todayStr();
    const huge = 99_999_999_999;
    const account = await core.putDocument({ type: "ledger_account", title: "Longest account", flavor: "checking", openingBalance: -huge, archived: false });
    await core.putDocument({ type: "ledger_transaction", title: "", kind: "expense", date: today, amount: huge, categoryId: "", accountId: account.id, payee: "Longest payee" });
    const allowance = await core.putDocument({ type: "pocket_allowance", title: "", name: "Longest allowance", period: "month", from: `${today.slice(0, 7)}-01`, to: "", amount: 1 });
    await core.putDocument({ type: "pocket_spend", title: "", allowanceId: allowance.id, date: today, amount: huge, label: "" });
  }, CORE_URL);
  const figures = page.locator("main [data-look-up-figure]");
  await expect(figures.filter({ hasText: "-€" }).first()).toBeVisible();
  for (const figure of await figures.all()) {
    const box = (await figure.boundingBox())!;
    const line = await figure.evaluate((el) => parseFloat(getComputedStyle(el).lineHeight));
    expect(box.height, `"${await figure.textContent()}" stays on one line`).toBeLessThan(line * 1.5);
  }
}

/**
 * Categorize with the longest content: a payee, note, Account and Category
 * named at length with unbroken words, and amounts in the billions, newest so
 * it is the one shown. Names wrap; every amount stays whole on one line
 * (ADR 0065).
 */
async function categorizeLongest(page: Page) {
  await workLocally(page);
  await page.evaluate(
    async ({ coreUrl, longWord }) => {
      const core = await import(/* @vite-ignore */ coreUrl);
      const long = (label: string) => `${label} with an exceptionally long name that keeps on going well past any sensible width ${longWord}`;
      const huge = 99_999_999_999;
      const account = await core.putDocument({ type: "ledger_account", title: long("Longest account"), flavor: "checking", openingBalance: 0, archived: false, importMapping: null });
      const category = await core.putDocument({ type: "ledger_category", title: long("Longest category"), kind: "expense", group: "", target: 1, accumulating: false });
      await core.putDocument({ type: "ledger_transaction", title: "", kind: "expense", date: "2099-12-31", amount: huge, categoryId: category.id, accountId: account.id, payee: long("Longest payee"), note: "" });
      await core.putDocument({ type: "ledger_transaction", title: "", kind: "expense", date: "2099-12-31", amount: huge, categoryId: "", accountId: account.id, payee: long("Longest payee"), note: long("Longest note") });
    },
    { coreUrl: CORE_URL, longWord: LONG_WORD },
  );
  const card = page.locator("main [data-categorize-card]");
  await expect(card).toContainText("Longest payee");
  const amounts = page.locator("main [data-categorize-card] .tabular-nums, main [data-categorize-choices] .tabular-nums, main [data-categorize-list] .tabular-nums");
  for (const amount of await amounts.all()) {
    const box = (await amount.boundingBox())!;
    const line = await amount.evaluate((el) => parseFloat(getComputedStyle(el).lineHeight));
    expect(box.height, `"${await amount.textContent()}" stays on one line`).toBeLessThan(line * 1.5);
  }
}

/** Categorize with every Transaction filed: it says nothing waits, and offers a way to import. */
async function categorizeNothingWaiting(page: Page) {
  await workLocally(page);
  await inCore(
    page,
    async (core) => {
      const category = await core.putDocument({ type: "ledger_category", title: "Filed", kind: "expense", group: "", target: 0, accumulating: false } as never);
      const income = await core.putDocument({ type: "ledger_category", title: "Filed income", kind: "income", group: "", target: 0, accumulating: false } as never);
      for (const t of (await core.documentsOf("ledger_transaction")) as unknown as { id: string; kind: string; categoryId?: string }[]) {
        if ((t.kind === "expense" || t.kind === "income") && !t.categoryId) await core.patchDocument(t.id, { categoryId: t.kind === "income" ? income.id : category.id });
      }
    },
    undefined,
  );
  await expect(page.locator("main").getByText("Nothing waiting")).toBeVisible();
}

/** Import statement's Account step (spec #952, ADR 0065), opened from Look up, with the longest Account names. */
async function importWhichAccount(page: Page) {
  await workLocally(page);
  await inCore(
    page,
    async (core, name) => {
      for (const title of [name, `${name} too`]) await core.putDocument({ type: "ledger_account", title, flavor: "checking", openingBalance: 0, archived: false, importMapping: null } as never);
    },
    longText("Account"),
  );
  await page.locator("main").getByRole("button", { name: "Import statement", exact: true }).click();
  await expect(page.getByRole("dialog").getByText("Which Account")).toBeVisible();
}

/**
 * Money's Spend at its longest (ADR 0065): an Allowance with the longest name, one far
 * overspent and one with the most left, opened on its Spends, and Spend again with the
 * longest label. Names wrap; amounts and each fact stay on one line.
 */
async function spendLongest(page: Page) {
  await workLocally(page);
  await inCore(
    page,
    async (core, name) => {
      const today = core.todayStr();
      const from = `${today.slice(0, 7)}-01`;
      const huge = 99_999_999_999;
      const over = await core.putDocument({ type: "pocket_allowance", title: "", name, period: "month", from, to: "", amount: 1, emoji: "", color: "" });
      await core.putDocument({ type: "pocket_spend", title: "", allowanceId: over.id, date: today, amount: huge, label: name });
      // Twice the most, spent once with the longest label: Spend again offers it, and the most is still left.
      const most = await core.putDocument({ type: "pocket_allowance", title: "", name: "Most left", period: "month", from, to: "", amount: 2 * huge, emoji: "", color: "" });
      await core.putDocument({ type: "pocket_spend", title: "", allowanceId: most.id, date: today, amount: huge, label: name });
    },
    longText("Allowance"),
  );
  await inCore(page, longestLedger, longText("Account"));
  const main = page.locator("main");
  await expect(main.locator("[data-spend-again-entry]")).toHaveCount(1);
  await expectFiguresOnOneLine(page);
  await main.locator("[data-spend-allowance]").filter({ hasText: "-€" }).locator("button[aria-expanded]").click();
  await expect(main.locator("[data-spend-spends]")).toBeVisible();
  for (const one of await main.locator("[data-spend-left], [data-spend-facts] > span, [data-spend-again-amount]").all()) {
    const box = (await one.boundingBox())!;
    const line = await one.evaluate((el) => parseFloat(getComputedStyle(el).lineHeight));
    expect(box.height, `"${await one.textContent()}" stays on one line`).toBeLessThan(line * 1.5);
  }
}

/**
 * The Ledger at its longest, for the month's figures beside Spend (spec #949): an
 * Account and a Category named at length, a net worth and a month's spending in the
 * billions, against a Target as large.
 */
async function longestLedger(core: Core, name: string) {
  const today = core.todayStr();
  const huge = 99_999_999_999;
  const account = await core.putDocument({ type: "ledger_account", title: name, flavor: "checking", openingBalance: -huge, archived: false });
  const category = await core.putDocument({ type: "ledger_category", title: name, kind: "expense", group: "", target: huge, accumulating: false });
  await core.putDocument({ type: "ledger_transaction", title: "", kind: "expense", date: today, amount: huge, categoryId: category.id, accountId: account.id, payee: name });
}

/** On the desk, each of the month's figures beside Spend, and how net worth moved, stays whole on one line (ADR 0065). */
async function expectFiguresOnOneLine(page: Page) {
  if ((page.viewportSize()?.width ?? 0) < 768) return;
  const figures = page.locator("main [data-spend-figures]");
  await expect(figures.getByText("Net worth", { exact: true })).toBeVisible();
  for (const one of await figures.locator("dd > span, [data-net-worth-move] > span").all()) {
    const box = (await one.boundingBox())!;
    const line = await one.evaluate((el) => parseFloat(getComputedStyle(el).lineHeight));
    expect(box.height, `"${await one.textContent()}" stays on one line`).toBeLessThan(line * 1.5);
  }
}

/** Money's Window on the desk, sized down to the least a Window takes. */
async function moneyInNarrowWindow(page: Page) {
  await workLocally(page);
  // A second Module from the Hub's index opens at 60% of the stage, in front; then it is sized down to the least a Window takes.
  await page.getByRole("navigation", { name: "Hub" }).getByRole("link", { name: "Money" }).click();
  const win = page.getByRole("region", { name: "Money", exact: true });
  await expect(win).toBeVisible();
  const c = (await win.locator("[data-window-corner]").boundingBox())!;
  await page.mouse.move(c.x + 4, c.y + 4);
  await page.mouse.down();
  await page.mouse.move(c.x - 2000, c.y + 4, { steps: 5 });
  await page.mouse.up();
  await expect.poll(async () => Math.round((await win.boundingBox())!.width)).toBe(320);
  return win;
}

/** Pocket in a 320 px Window on the desk: its buttons wrap under the title, which stays on one line. */
async function pocketInNarrowWindow(page: Page) {
  if ((page.viewportSize()?.width ?? 0) < 768) return;
  const win = await moneyInNarrowWindow(page);
  await win.getByRole("link", { name: "Look up", exact: true }).click();
  await win.locator("[data-look-up-places]").getByRole("link", { name: "Pocket" }).click();
  const title = win.getByRole("heading", { level: 1, name: "Pocket" });
  await expect(title).toBeVisible();
  const line = await title.evaluate((el) => parseFloat(getComputedStyle(el).lineHeight));
  expect((await title.boundingBox())!.height, "the title stays on one line").toBeLessThan(line * 1.5);
}

/**
 * Money's Spend at its longest in a 320 px Window on the desk (spec #949, ADR 0065):
 * the month's figures go under Spend, and nothing scrolls sideways.
 */
async function spendInNarrowWindow(page: Page) {
  if ((page.viewportSize()?.width ?? 0) < 768) return;
  const win = await moneyInNarrowWindow(page);
  await spendLongest(page);
  const main = win.locator("main");
  await expect(main.locator("[data-spend-figures]")).toBeVisible();
  expect(await main.evaluate((el) => el.scrollWidth - el.clientWidth), "Spend scrolls sideways").toBeLessThanOrEqual(0);
  await expectFiguresOnOneLine(page);
}

/**
 * Money's Spend with the longest amount keyed in (spec #948, ADR 0065): the same
 * Allowances, ready to take it, each showing what would be left. The pad's amount,
 * what would be left and each fact stay on one line.
 */
async function spendKeyed(page: Page) {
  await workLocally(page);
  await inCore(
    page,
    async (core, name) => {
      const today = core.todayStr();
      const from = `${today.slice(0, 7)}-01`;
      const huge = 99_999_999_999;
      const over = await core.putDocument({ type: "pocket_allowance", title: "", name, period: "month", from, to: "", amount: 1, emoji: "", color: "" });
      await core.putDocument({ type: "pocket_spend", title: "", allowanceId: over.id, date: today, amount: huge, label: name });
      await core.putDocument({ type: "pocket_allowance", title: "", name: "Most left", period: "month", from, to: "", amount: huge, emoji: "", color: "" });
    },
    longText("Allowance"),
  );
  const pad = page.locator("[data-pad]");
  for (let i = 0; i < 8; i++) await pad.getByRole("button", { name: "9", exact: true }).click();
  await expect(page.locator("[data-pad-amount]")).toHaveText("€999,999.99");
  await expect(page.locator("main [data-spend-allowance]:not([data-ready])")).toHaveCount(0);
  for (const one of await page.locator("main").locator("[data-pad-amount], [data-spend-left], [data-spend-facts] > span").all()) {
    const box = (await one.boundingBox())!;
    const line = await one.evaluate((el) => parseFloat(getComputedStyle(el).lineHeight));
    expect(box.height, `"${await one.textContent()}" stays on one line`).toBeLessThan(line * 1.5);
  }
}

/**
 * Money's Targets with the longest Target keyed in (spec #951, ADR 0065): an expense
 * Category with the longest name, far over, as a pot marked this month only, chosen on
 * the pad, with the longest figures at the top, Spent and Average, and uncategorized
 * spending. Names wrap; the pad's amount, what is left and each figure stay on one line.
 */
async function targetsKeyed(page: Page) {
  await workLocally(page);
  await inCore(
    page,
    async (core, name) => {
      const today = core.todayStr();
      const huge = 99_999_999_999;
      const c = await core.putDocument({ type: "ledger_category", title: name, kind: "expense", group: name, target: 1, accumulating: true });
      await core.putDocument({ type: "ledger_allocation", title: "", categoryId: c.id, month: today.slice(0, 7), amount: 2 });
      const spend = { type: "ledger_transaction", title: "", kind: "expense", date: today, amount: huge, accountId: "", fromAccountId: "", toAccountId: "", categoryId: c.id, payee: "", note: "", importId: "" };
      await core.putDocument(spend);
      // Last month's, so Average has a history to read; uncategorized spending and income, for the top.
      const last = new Date(`${today.slice(0, 7)}-15T12:00:00Z`);
      last.setUTCMonth(last.getUTCMonth() - 1);
      await core.putDocument({ ...spend, date: last.toISOString().slice(0, 10) });
      await core.putDocument({ ...spend, categoryId: "" });
      await core.putDocument({ ...spend, kind: "income", categoryId: "" });
    },
    longText("Category"),
  );
  const row = page.locator("main [data-target-row]").filter({ hasText: "this month only" }).first();
  await row.locator("[data-target-choose]").click();
  const pad = page.locator("[data-pad]");
  for (let i = 0; i < 8; i++) await pad.getByRole("button", { name: "9", exact: true }).click();
  await expect(page.locator("[data-pad-amount]")).toHaveText("€999,999.99");
  await expect(pad.getByRole("button", { name: /^Average / })).toBeVisible();
  for (const one of await page.locator("main").locator("[data-pad-amount], [data-target-left], [data-target-of], [data-target-totals] dd").all()) {
    const box = (await one.boundingBox())!;
    const line = await one.evaluate((el) => parseFloat(getComputedStyle(el).lineHeight));
    expect(box.height, `"${await one.textContent()}" stays on one line`).toBeLessThan(line * 1.5);
  }
}

/** Dismisses the "You're signed out" notice a fresh store greets with, so the page under it is checked. */
async function workLocally(page: Page) {
  // Once dismissed it stays away until the page loads again: don't wait for it a second time.
  if (await page.evaluate(() => "__workingLocally" in window)) return;
  const local = page.getByRole("button", { name: "Work locally" });
  await local.waitFor({ timeout: 3000 }).then(
    async () => {
      await local.click();
      await page.evaluate(() => Object.assign(window, { __workingLocally: true }));
    },
    () => {},
  );
}

/** A Prices Product page → Edit: the Product dialog, its Measure controls included. */
async function openProductEdit(page: Page) {
  await workLocally(page);
  await page.getByRole("button", { name: "Edit" }).first().click();
  await expect(page.getByRole("dialog")).toBeVisible();
}

/**
 * A Prices Product page → Edit → Merge into a Product of another dimension
 * (ADR 0084): the picker lists it with its Measure, and the dialog says how
 * many of the Product's Lines will need an amount.
 */
async function openProductMerge(page: Page) {
  await workLocally(page);
  const target = longText("Merge target");
  await page.evaluate(
    async ([coreUrl, title]) => {
      const core = await import(/* @vite-ignore */ coreUrl);
      const id = location.pathname.split("/").pop();
      const own = (await core.documentsOf("price_product")).find((p: { id: string }) => p.id === id);
      for (const l of await core.documentsOf("price_line")) await core.patchDocument(l.id, { productId: id, needsAmount: false });
      const dimension = own?.dimension === "length" ? "mass" : "length";
      await core.putDocument({ type: "price_product", title, dimension, unit: dimension === "length" ? "m" : "kg", countName: "", labels: [], folder: "", tags: [] });
    },
    [CORE_URL, target] as const,
  );
  await page.getByRole("button", { name: "Edit" }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("combobox", { name: "Merge into" }).click();
  await page.getByRole("option", { name: new RegExp(`^${target.slice(0, 20)}`) }).click();
  await expect(dialog.getByRole("status")).toContainText("will need an amount");
}

/**
 * A Prices Product page with two Measures (ADR 0084): the page's Product made
 * a count also weighed, compared by weight, and every Line given a second
 * amount — so both unit prices show, the compared-by one leading.
 */
async function withTwoMeasures(page: Page) {
  await workLocally(page);
  await page.evaluate(async (coreUrl) => {
    const core = await import(/* @vite-ignore */ coreUrl);
    const id = location.pathname.split("/").pop();
    await core.patchDocument(id, { dimension: "count", unit: "pc", countName: "", secondaryDimension: "mass", secondaryUnit: "g", compareBy: "secondary" });
    for (const l of await core.documentsOf("price_line")) await core.patchDocument(l.id, { productId: id, needsAmount: false, secondAmount: 0.24 });
  }, CORE_URL);
  await expect(page.getByText("also mass")).toBeVisible();
}

/** withTwoMeasures, then Edit: the secondary Measure and compare-by controls. */
async function openTwoMeasuresEdit(page: Page) {
  await withTwoMeasures(page);
  await page.getByRole("button", { name: "Edit" }).first().click();
  await expect(page.getByRole("dialog").getByRole("combobox", { name: "Compare by" })).toBeVisible();
}

/**
 * Prices with the needs-amount inbox (ADR 0084): every seeded Line marked as
 * needing an amount — its Product changed dimension — so the loud banner
 * shows, then the inbox opened over it.
 */
async function openNeedsAmount(page: Page) {
  await workLocally(page);
  await page.evaluate(async (coreUrl) => {
    const core = await import(/* @vite-ignore */ coreUrl);
    for (const l of await core.documentsOf("price_line")) await core.patchDocument(l.id, { needsAmount: true });
  }, CORE_URL);
  await page.getByRole("button", { name: /need.? an amount/ }).click();
  await expect(page.getByRole("dialog", { name: "Lines that need an amount" })).toBeVisible();
}

/** A Knowledge Topic page at one of its sections (#751): where a Topic made by a helper is checked. */
async function openTopic(page: Page, id: string, section: "practice" | "kept" | "decks" | "puzzles" | "settings") {
  await page.goto(section === "practice" ? `/module/languages/topics/${id}` : `/module/languages/topics/${id}/${section}`);
  await workLocally(page);
}

/**
 * Knowledge → Puzzles over a Topic with one Word a Wordle-like can draw (ADR
 * 0106): a short term met reversed, with the longest meaning, notes, origin
 * and Sentence translation a person could type.
 */
async function withPuzzleWord(page: Page) {
  await workLocally(page);
  const id = await page.evaluate(
    async ([coreUrl, long, word]) => {
      const core = await import(/* @vite-ignore */ coreUrl);
      const topic = await core.putDocument({ type: "language", title: long, name: long, newCap: 10, archived: false, tallies: [], tags: [] });
      const at = new Date(Date.now() - 3 * 86_400_000).toISOString();
      const w = await core.putDocument({ type: "language_word", languageId: topic.id, term: "palabra", meaning: `${long} ${word}`, notes: `${long} ${word}`, origin: `${long} ${word}`, originId: "", paused: false, addedAt: at, tags: [] });
      await core.putDocument({ type: "language_sentence", languageId: topic.id, text: "Una {{palabra}} más", translation: `${long} ${word}`, origin: "", originId: "", paused: false, addedAt: at, tags: [] });
      await core.putDocument({ type: "language_recall", title: "", languageId: topic.id, itemId: w.id, slot: "reverse", grade: "pass", at, tags: [] });
      return topic.id as string;
    },
    [CORE_URL, longText("Puzzle topic"), LONG_WORD] as const,
  );
  await openTopic(page, id, "puzzles");
  await expect(page.getByRole("button", { name: "Play" }).first()).toBeVisible();
}

/** …and today's Wordle-like opened, one guess in. */
async function playPuzzle(page: Page) {
  await withPuzzleWord(page);
  await page.getByRole("button", { name: "Play" }).last().click();
  const guess = page.getByLabel("Guess 1 of 6");
  await guess.fill("palomas");
  await guess.press("Enter");
  await expect(page.getByLabel("Guess 2 of 6")).toBeVisible();
}

/** …and given up: the end, the Word in full. */
async function givenUpPuzzle(page: Page) {
  await playPuzzle(page);
  await page.getByRole("button", { name: "Give up" }).click();
  await expect(page.getByRole("button", { name: "Practise now" })).toBeVisible();
}

/** Knowledge → Practice with many Decks of the longest names, "Mix decks" on and all of them ticked (#430). */
async function mixingDecks(page: Page) {
  await workLocally(page);
  const id = await page.evaluate(
    async ([coreUrl, long, word]) => {
      const core = await import(/* @vite-ignore */ coreUrl);
      const topic = await core.putDocument({ type: "language", title: long, name: long, newCap: 10, archived: false, tallies: [], tags: [] });
      const at = new Date(Date.now() - 3 * 86_400_000).toISOString();
      const w = await core.putDocument({ type: "language_word", languageId: topic.id, term: word, meaning: long, notes: "", origin: "", originId: "", paused: false, addedAt: at, tags: [] });
      for (let d = 0; d < 8; d++) await core.putDocument({ type: "language_deck", title: `${long} ${d}`, name: `${long} ${d}`, languageId: topic.id, members: [w.id], tags: [] });
      return topic.id as string;
    },
    [CORE_URL, longText("Mix topic"), LONG_WORD] as const,
  );
  await openTopic(page, id, "practice");
  await page.getByRole("button", { name: "Mix decks" }).click();
  for (let d = 0; d < 8; d++) await page.getByRole("button", { pressed: false }).filter({ hasText: longText("Mix topic") }).filter({ hasText: " due" }).first().click();
  await expect(page.getByRole("button", { name: /decks together/ })).toBeVisible();
}

/** Knowledge → Practice with Leeches of the longest questions, fail counts and all (#433). */
async function withLeeches(page: Page) {
  await workLocally(page);
  const id = await page.evaluate(
    async ([coreUrl, long, word]) => {
      const core = await import(/* @vite-ignore */ coreUrl);
      const topic = await core.putDocument({ type: "language", title: long, name: long, newCap: 10, archived: false, tallies: [], tags: [] });
      const at = new Date(Date.now() - 3 * 86_400_000).toISOString();
      for (let i = 0; i < 3; i++) {
        const w = await core.putDocument({ type: "language_word", title: `${word}${i}`, languageId: topic.id, term: `${word}${i}`, meaning: `${long} ${i}`, notes: "", origin: "", originId: "", paused: false, addedAt: at, tags: [] });
        for (let k = 0; k < 5; k++) await core.putDocument({ type: "language_recall", title: "fail", languageId: topic.id, itemId: w.id, slot: "reverse", grade: "fail", at: new Date(Date.now() - (k + 1) * 3_600_000).toISOString(), tags: [] });
      }
      return topic.id as string;
    },
    [CORE_URL, longText("Leech topic"), LONG_WORD] as const,
  );
  await openTopic(page, id, "practice");
  await expect(page.getByRole("heading", { name: "Leeches" })).toBeVisible();
}

/**
 * Knowledge → a Topic's Settings with the longest Tallies list (#755): Tallies to
 * Habits and Stats of the longest names, half counting the daily Puzzle.
 */
async function withLongTallies(page: Page) {
  await workLocally(page);
  const id = await page.evaluate(
    async ([coreUrl, long, word]) => {
      const core = await import(/* @vite-ignore */ coreUrl);
      const tallies: { target: string; value: string; occurrence?: string }[] = [];
      for (let i = 0; i < 6; i++) {
        const h = await core.putDocument({ type: "habit", title: `${long} ${word} ${i}`, difficulty: "normal", tags: [] });
        tallies.push({ target: `lifelevel/${h.id}`, value: "one", ...(i % 2 ? { occurrence: "daily Puzzle finished" } : {}) });
        const s = await core.putDocument({ type: "stat", title: `${long} ${word} ${i}`, kind: "additive", unit: word, defaultIncrement: 1, universeSize: 0, items: [], tags: [] });
        tallies.push({ target: `stats/${s.id}`, value: "one", ...(i % 2 ? {} : { occurrence: "daily Puzzle finished" }) });
      }
      const topic = await core.putDocument({ type: "language", title: long, name: long, newCap: 10, archived: false, enyeOwn: true, tallies, tags: [] });
      return topic.id as string;
    },
    [CORE_URL, longText("Tally topic"), LONG_WORD] as const,
  );
  await openTopic(page, id, "settings");
  await expect(page.getByRole("button", { name: "Remove tally" })).toHaveCount(12);
}

/** Knowledge → Practice on a due Sentence whose blank has the longest answer, revealed after typing the longest attempt (ADR 0116). */
async function typedAttemptRevealed(page: Page) {
  await workLocally(page);
  const id = await page.evaluate(
    async ([coreUrl, long, word]) => {
      const core = await import(/* @vite-ignore */ coreUrl);
      const topic = await core.putDocument({ type: "language", title: long, name: long, newCap: 10, archived: false, tallies: [], tags: [] });
      const at = new Date(Date.now() - 3 * 86_400_000).toISOString();
      await core.putDocument({ type: "language_sentence", title: long, languageId: topic.id, text: `${long} {{${word}}}`, translation: long, notes: "", origin: "", originId: "", paused: false, addedAt: at, tags: [] });
      return topic.id as string;
    },
    [CORE_URL, longText("Typed topic"), LONG_WORD] as const,
  );
  await openTopic(page, id, "practice");
  await page.getByRole("button", { name: /^Practise / }).filter({ hasText: longText("Typed topic") }).click();
  const field = page.getByLabel("Your answer");
  await field.fill(`${LONG_WORD}${LONG_WORD}`);
  await field.press("Enter");
  await expect(page.getByTestId("attempt-vs-answer")).toBeVisible();
}

/**
 * Knowledge → a Topic's Practice in focus mode (#757) at its longest: the
 * strip naming a Topic of the longest name, a Sentence of the longest text,
 * translation and notes, revealed after typing the longest attempt.
 */
async function practiceInFocus(page: Page) {
  await workLocally(page);
  const id = await page.evaluate(
    async ([coreUrl, long, word]) => {
      const core = await import(/* @vite-ignore */ coreUrl);
      const topic = await core.putDocument({ type: "language", title: long, name: long, newCap: 10, archived: false, tallies: [], tags: [] });
      const at = new Date(Date.now() - 3 * 86_400_000).toISOString();
      await core.putDocument({ type: "language_sentence", title: long, languageId: topic.id, text: `${long} {{${word}}} ${long}`, translation: `${long} ${word}`, notes: `${long} ${word} ${long}`, origin: "", originId: "", paused: false, addedAt: at, tags: [] });
      return topic.id as string;
    },
    [CORE_URL, longText("Focus topic"), LONG_WORD] as const,
  );
  await page.goto(`/module/languages?practice=topic%3A${id}`);
  await workLocally(page);
  await expect(page.getByRole("region", { name: "This practice" })).toBeVisible();
  const field = page.getByLabel("Your answer");
  await field.fill(`${LONG_WORD}${LONG_WORD} ${longText("Typed")}`);
  await field.press("Enter");
  await expect(page.getByTestId("attempt-vs-answer")).toBeVisible();
}

/**
 * Knowledge → a practice at its end (#758): the summary with Topics of the
 * longest name, and Leeches of the longest text. Three old fails and the one given
 * in the practice make the Leech.
 */
async function practiceEnded(page: Page) {
  await workLocally(page);
  const id = await page.evaluate(
    async ([coreUrl, long, word]) => {
      const core = await import(/* @vite-ignore */ coreUrl);
      const topic = await core.putDocument({ type: "language", title: long, name: long, newCap: 10, archived: false, tallies: [], tags: [] });
      const at = new Date(Date.now() - 3 * 86_400_000).toISOString();
      const w = await core.putDocument({ type: "language_word", title: long, languageId: topic.id, term: `${long} ${word}`, meaning: `${long} ${word}`, notes: "", origin: "", originId: "", paused: false, addedAt: at, tags: [] });
      for (let k = 0; k < 3; k++) await core.putDocument({ type: "language_recall", title: "fail", languageId: topic.id, itemId: w.id, slot: "reverse", grade: "fail", typed: "", at: new Date(Date.now() - (k + 2) * 86_400_000).toISOString(), tags: [] });
      await core.putDocument({ type: "language_recall", title: "pass", languageId: topic.id, itemId: w.id, slot: "forward", grade: "pass", typed: "", at: new Date(Date.now() - 2 * 3_600_000).toISOString(), tags: [] });
      return topic.id as string;
    },
    [CORE_URL, longText("Ended topic"), LONG_WORD] as const,
  );
  await page.goto(`/module/languages?practice=topic%3A${id}`);
  await workLocally(page);
  await expect(page.getByRole("region", { name: "This practice" })).toBeVisible();
  await page.getByRole("button", { name: "Show answer" }).click();
  await page.getByRole("button", { name: "Fail" }).click();
  // The failed Prompt comes back inside the sitting; passing it runs the queue out.
  await page.getByRole("button", { name: "Show answer" }).click();
  await page.getByRole("button", { name: "Pass" }).click();
  await expect(page.getByRole("heading", { name: /^Practice done/ })).toBeVisible();
  await expect(page.getByText(/^Leeches met/)).toBeVisible();
}

/** Knowledge → Words: a Word with a long draft change and Recalls holding long typed attempts, its peek opened (ADR 0115, 0116). */
async function wordWithDraftChange(page: Page) {
  await workLocally(page);
  const id = await page.evaluate(
    async ([coreUrl, long, word]) => {
      const core = await import(/* @vite-ignore */ coreUrl);
      const topic = await core.putDocument({ type: "language", title: long, name: long, newCap: 10, archived: false, tallies: [], tags: [] });
      const at = new Date(Date.now() - 3 * 86_400_000).toISOString();
      const w = await core.putDocument({ type: "language_word", title: "draftword", languageId: topic.id, term: "draftword", meaning: `${long} ${word}`, notes: `${long} ${word}`, origin: "", originId: "", paused: false, addedAt: at, tags: [], draftChange: { meaning: `${long} ${word} ${word}`, notes: `${word}${word}` } });
      for (let k = 0; k < 3; k++) await core.putDocument({ type: "language_recall", title: "fail", languageId: topic.id, itemId: w.id, slot: "reverse", grade: "fail", typed: `${long} ${word}`, at: new Date(Date.now() - (k + 1) * 3_600_000).toISOString(), tags: [] });
      return topic.id as string;
    },
    [CORE_URL, longText("Draft word topic"), LONG_WORD] as const,
  );
  await openTopic(page, id, "kept");
  await page.getByRole("button", { name: /^draftword/ }).click();
  await expect(page.getByRole("dialog").getByRole("region", { name: "Draft change" })).toBeVisible();
}

/**
 * Knowledge → Puzzles over a Topic with four Decks a Connections can draw
 * from (ADR 0106): the longest Deck names, and Words and Facts with the
 * longest terms, answers, meanings, questions, notes and origins.
 */
/**
 * Knowledge → Decks over a Deck of agent drafts (ADR 0115), its review opened:
 * a Word, a Sentence and a Fact with the longest terms, notes and origin a person could type.
 */
async function withDraftReview(page: Page) {
  await workLocally(page);
  const id = await page.evaluate(
    async ([coreUrl, long, word]) => {
      const core = await import(/* @vite-ignore */ coreUrl);
      const topic = await core.putDocument({ type: "language", title: long, name: long, newCap: 10, archived: false, tallies: [], tags: [] });
      const at = new Date().toISOString();
      const common = { languageId: topic.id, notes: `${long} ${word}`, origin: `${long} ${word}`, originId: "", paused: false, draft: true, addedAt: at, tags: [] };
      const members = [
        (await core.putDocument({ type: "language_word", term: `${word} ${long}`, meaning: `${long} ${word}`, ...common })).id,
        (await core.putDocument({ type: "language_sentence", text: `${long} {{${word}}}`, translation: `${long} ${word}`, ...common })).id,
        (await core.putDocument({ type: "knowledge_fact", title: `${long} ${word}`, question: `${long} ${word}`, answer: `${word} ${long}`, ...common })).id,
      ];
      await core.putDocument({ type: "language_deck", title: long, name: long, languageId: topic.id, members, tags: [] });
      return topic.id as string;
    },
    [CORE_URL, longText("Draft deck"), LONG_WORD] as const,
  );
  await openTopic(page, id, "decks");
}

/** …and the Deck's drafts reviewed. */
async function reviewingDrafts(page: Page) {
  await withDraftReview(page);
  await page.getByRole("button", { name: /^Review \d+ drafts?$/ }).first().click();
  await expect(page.getByRole("dialog").getByText("Draft 1 of 3")).toBeVisible();
}

async function withConnections(page: Page) {
  await workLocally(page);
  const id = await page.evaluate(
    async ([coreUrl, long, word]) => {
      const core = await import(/* @vite-ignore */ coreUrl);
      const topic = await core.putDocument({ type: "language", title: long, name: long, newCap: 10, archived: false, tallies: [], tags: [] });
      const at = new Date(Date.now() - 3 * 86_400_000).toISOString();
      for (let d = 0; d < 4; d++) {
        const members: string[] = [];
        for (let i = 0; i < 4; i++) {
          const item =
            i % 2
              ? await core.putDocument({ type: "knowledge_fact", title: `${long} ${d}${i}`, languageId: topic.id, question: `${long} ${d}${i}`, answer: `${word}${d}${i} ${long}`, notes: `${long} ${word}`, origin: `${long} ${word}`, originId: "", paused: false, addedAt: at, tags: [] })
              : await core.putDocument({ type: "language_word", languageId: topic.id, term: `${word}${d}${i}`, meaning: `${long} ${word}`, notes: `${long} ${word}`, origin: `${long} ${word}`, originId: "", paused: false, addedAt: at, tags: [] });
          await core.putDocument({ type: "language_recall", title: "", languageId: topic.id, itemId: item.id, slot: "forward", grade: "pass", at, tags: [] });
          members.push(item.id);
        }
        await core.putDocument({ type: "language_deck", title: `${long} ${d}`, name: `${long} ${d}`, languageId: topic.id, members, tags: [] });
      }
      return topic.id as string;
    },
    [CORE_URL, longText("Connections topic"), LONG_WORD] as const,
  );
  await openTopic(page, id, "puzzles");
  await expect(page.getByRole("button", { name: "Play" }).first()).toBeVisible();
}

/** …and today's Connections opened, four tiles picked and submitted. */
async function playConnections(page: Page) {
  await withConnections(page);
  await page.locator("div").filter({ hasText: "Connections · not started" }).getByRole("button", { name: "Play" }).last().click();
  const tiles = page.getByRole("group", { name: "Items left" }).getByRole("button");
  for (let i = 0; i < 4; i++) await tiles.nth(i).click();
  await page.getByRole("button", { name: "Submit" }).click();
  await expect(page.getByText(/mistakes left/)).toBeVisible();
}

/** …and given up: the end, every group under its Deck, each item in full. */
async function givenUpConnections(page: Page) {
  await playConnections(page);
  await page.getByRole("button", { name: "Give up" }).click();
  await expect(page.getByRole("button", { name: "Practise now" })).toBeVisible();
}

/**
 * Knowledge → Puzzles over a Topic whose kept material makes a crossword
 * (ADR 0106): four Words, a Fact and a Sentence blank, all met, with the
 * longest meaning, question and translation a person could type.
 */
async function withCrossword(page: Page) {
  await workLocally(page);
  const id = await page.evaluate(
    async ([coreUrl, long, word]) => {
      const core = await import(/* @vite-ignore */ coreUrl);
      const topic = await core.putDocument({ type: "language", title: long, name: long, newCap: 10, archived: false, tallies: [], tags: [] });
      const at = new Date(Date.now() - 3 * 86_400_000).toISOString();
      const met = (itemId: string, slot: string) => core.putDocument({ type: "language_recall", title: "", languageId: topic.id, itemId, slot, grade: "pass", at, tags: [] });
      for (const term of ["casa", "mapa", "sala", "pasa"]) {
        const w = await core.putDocument({ type: "language_word", languageId: topic.id, term, meaning: `${long} ${word}`, notes: `${long} ${word}`, origin: `${long} ${word}`, originId: "", paused: false, addedAt: at, tags: [] });
        await met(w.id, "reverse");
      }
      const f = await core.putDocument({ type: "knowledge_fact", languageId: topic.id, question: `${long} ${word}?`, answer: "lata", notes: `${long} ${word}`, origin: "", originId: "", paused: false, addedAt: at, tags: [] });
      await met(f.id, "forward");
      const s = await core.putDocument({ type: "language_sentence", languageId: topic.id, text: `${long} {{nata}} ${word}`, translation: `${long} ${word}`, origin: "", originId: "", paused: false, addedAt: at, tags: [] });
      await met(s.id, "blank:nata");
      return topic.id as string;
    },
    [CORE_URL, longText("Crossword topic"), LONG_WORD] as const,
  );
  await openTopic(page, id, "puzzles");
  await expect(page.getByText(/Crossword · not started/).first()).toBeVisible();
}

/** …and today's crossword opened, a letter in. */
async function playCrossword(page: Page) {
  await withCrossword(page);
  await page.locator("div").filter({ hasText: "Crossword · not started" }).getByRole("button", { name: "Play" }).last().click();
  await expect(page.getByRole("grid", { name: "Crossword" })).toBeVisible();
  await page.getByRole("group", { name: "Letters" }).getByRole("button", { name: "a", exact: true }).click();
}

/** …and given up: the end, every answer's material in full. */
async function givenUpCrossword(page: Page) {
  await playCrossword(page);
  await page.getByRole("button", { name: "Give up" }).click();
  await expect(page.getByRole("button", { name: "Practise now" })).toBeVisible();
}

/**
 * Knowledge → a Puzzle opened from Today, in focus mode (#759), at its longest:
 * the Topic's setup (`setup`, one of the Puzzle helpers above) of the longest
 * names, clues and items, then Today's Puzzles' Play of that format. The Module's
 * chrome is out of the way, the board scrolls and the keys and buttons hold the foot.
 */
function puzzleInFocus(setup: (page: Page) => Promise<void>, topic: string, format: string, ready: (page: Page) => Promise<void>) {
  return async (page: Page) => {
    await setup(page);
    await page.goto("/module/languages");
    await workLocally(page);
    await page.getByRole("region", { name: "Today's Puzzles" }).getByRole("button", { name: new RegExp(`${topic}.* · ${format}`) }).click();
    await expect(page.getByRole("button", { name: "Close puzzle" })).toBeVisible();
    await ready(page);
  };
}

const wordleInFocus = puzzleInFocus(withPuzzleWord, "Puzzle topic", "Wordle-like", async (page) => {
  await expect(page.getByLabel("Guess 1 of 6")).toBeVisible();
  await page.getByLabel("Guess 1 of 6").fill("palomas");
});
const connectionsInFocus = puzzleInFocus(withConnections, "Connections topic", "Connections", async (page) => {
  const tiles = page.getByRole("group", { name: "Items left" }).getByRole("button");
  for (let i = 0; i < 4; i++) await tiles.nth(i).click();
});
const crosswordInFocus = puzzleInFocus(withCrossword, "Crossword topic", "Crossword", async (page) => {
  await page.getByRole("group", { name: "Letters" }).getByRole("button", { name: "a", exact: true }).click();
});

/** Journal → Types → the Type editor over the seeded People type. */
async function openPeopleTypeEditor(page: Page) {
  await workLocally(page);
  await page.getByRole("button", { name: /^Edit the type People/ }).first().click();
}

/**
 * A family App's QuickAdd with its list open over a very long typed title: the
 * "Add …" row, and where the lookup is keyless (Open Library, MusicBrainz)
 * one hit with a long title and byline, answered here so nothing leaves the machine.
 */
async function openQuickAdd(page: Page) {
  await page.route(/^https:\/\/(?!localhost)/, (route) => {
    const url = route.request().url();
    const title = longText("Looked-up title");
    const creator = longText("Looked-up creator");
    if (url.startsWith("https://openlibrary.org/search.json"))
      return route.fulfill({ json: { docs: [{ key: "/works/OL1W", title, author_name: [creator], first_publish_year: 1999 }] } });
    if (url.startsWith("https://musicbrainz.org/ws/2/release-group"))
      return route.fulfill({ json: { "release-groups": [{ id: "e2e", title, "first-release-date": "1999", "artist-credit": [{ name: creator }] }] } });
    return route.abort();
  });
  await workLocally(page);
  await page.getByRole("combobox", { name: /^Quick add/ }).fill(longText("Typed title"));
  await expect(page.getByRole("listbox", { name: "Lookup results" }).getByRole("option").first()).toContainText("Add “Typed title");
}

/**
 * The first Stat (the seed's, an Additive one with a five-digit Quota) given
 * a seven-digit Daily quota and a seven-digit amount logged today, its unit
 * the longest a person could type (ADR 0139): today's reading on its page and
 * the Quota's line on its chart, or on the Stats list its tile. With `peek`,
 * its Peek opened over the page.
 */
function sevenDigitQuota(peek: boolean) {
  return async (page: Page) => {
    await workLocally(page);
    await page.evaluate(
      async ([coreUrl, unit, peek]) => {
        const core = await import(/* @vite-ignore */ coreUrl);
        const [stat] = await core.documentsOf("stat");
        await core.patchDocument(stat.id, { kind: "additive", unit, quota: 1234567.89 });
        await core.putDocument({ type: "stat_entry", statId: stat.id, value: 9876543.21, item: "", ts: new Date().toISOString(), tags: [] });
        if (peek) core.openPeek(stat.id);
      },
      [CORE_URL, longText("unit"), peek] as const,
    );
    if (peek) await page.getByRole("dialog").getByLabel("Daily quota").waitFor();
    else await page.getByText("Daily quota met").waitFor();
  };
}

/** A Stat's page with a long-named item logged, its date tapped: the "Change when" dialog (ADR 0142). */
async function changeEntryWhen(page: Page) {
  await workLocally(page);
  await page.evaluate(
    async ([coreUrl, item]) => {
      const core = await import(/* @vite-ignore */ coreUrl);
      const id = location.pathname.split("/").pop();
      await core.patchDocument(id, { kind: "collection" });
      // Dated past every seeded Entry, so it is the first row.
      await core.putDocument({ type: "stat_entry", statId: id, value: 1, item, ts: new Date(Date.now() + 60_000).toISOString(), tags: [] });
    },
    [CORE_URL, longText("item")] as const,
  );
  await page.getByRole("button", { name: /^Change when, / }).first().click();
  await page.getByRole("dialog", { name: "Change when" }).waitFor();
}

/**
 * A family App's Shelf switch (ToggleGroup): on the desk the arrow keys move
 * between choices and Enter picks one; on a phone it is a select, left open.
 */
async function openShelf(page: Page) {
  await workLocally(page);
  if ((page.viewportSize()?.width ?? 0) < 768) {
    await page.getByRole("combobox", { name: "Shelf" }).click();
    await expect(page.getByRole("listbox")).toBeVisible();
    return;
  }
  const shelf = page.getByRole("radiogroup", { name: "Shelf" });
  await shelf.getByRole("radio", { checked: true }).focus();
  await page.keyboard.press("ArrowRight");
  const next = shelf.getByRole("radio").nth(1); // the page opens on All, which leads: the arrow reaches the next Shelf
  await expect(next).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(next).toHaveAttribute("aria-checked", "true");
}

/**
 * The Library's Gallery at its longest (#806): 500 works drawn as books, among
 * them the longest title, as a book with no cover, a comic whose cover fails to
 * load and a 1,150-chapter manga (the thickest book); then its Shelf switch, as
 * `openShelf` leaves it. All are on the To do shelf it picks.
 */
async function libraryGallery(page: Page) {
  await workLocally(page);
  const long = longText("A work on the shelf");
  await page.evaluate(
    async ([coreUrl, long]) => {
      const core = await import(/* @vite-ignore */ coreUrl);
      const types = ["book", "comic", "manga"];
      const base = { body: "", authors: [], engagement: "UNSTARTED", acquisition: "WANTED", slot: 0, addedOn: "2026-01-01", coverUrl: "" };
      const works = Array.from({ length: 497 }, (_, i) => ({ ...base, type: types[i % 3], title: `Work ${i + 1}`, size: (i * 37) % 900 }));
      // A same-origin path that is no image: the cover fails to load, as a dead lookup link does.
      works.push({ ...base, type: "book", title: long, size: 0 }, { ...base, type: "comic", title: long, size: 12, coverUrl: "/e2e-no-such-cover.jpg" }, { ...base, type: "manga", title: long, size: 1150 });
      await core.putDocuments(works);
    },
    [CORE_URL, long] as const,
  );
  await expect(page.getByRole("button", { name: `Open ${long}`, exact: true })).toHaveCount(3);
  await openShelf(page);
  await expect(page.locator('[data-drawn-book][data-type="comic"][data-cover="outline"]')).not.toHaveCount(0);
}

/**
 * The Cinema's or the Discotheque's Gallery at its longest (#809): 500 works
 * drawn as posters or sleeves, among them the longest title by the longest
 * creator with no cover, one whose cover fails to load, and one in progress
 * with its Parts tracked over a 1,150-part run (the series in Seasons, so its
 * poster carries a strip), and six more in progress, started before it; then
 * its Shelf switch, as `openShelf` leaves it, on the To do shelf the others are
 * on. Unfiltered, the page opens with the In progress row (#810): the long one
 * first, its main button showing its widest run number whole, and the row
 * too wide for the page, so it scrolls sideways by itself.
 */
function mediaGallery(type: "movie" | "music") {
  return async (page: Page) => {
    await workLocally(page);
    const long = longText("A work on the shelf");
    await page.evaluate(
      async ([coreUrl, type, long]) => {
        const core = await import(/* @vite-ignore */ coreUrl);
        const base = { body: "", engagement: "UNSTARTED", addedOn: "2026-01-01", coverUrl: "", creator: "", year: 1979 };
        const works: Record<string, unknown>[] = Array.from({ length: 497 }, (_, i) => ({ ...base, type: type === "movie" && i % 2 ? "series" : type, title: `Work ${i + 1}`, ...(i < 6 && { engagement: "IN_PROGRESS", startedOn: "2026-01-01" }) }));
        // A same-origin path that is no image: the cover fails to load, as a dead lookup link does.
        works.push({ ...base, type, title: long, creator: long }, { ...base, type, title: long, creator: long, coverUrl: "/e2e-no-such-cover.jpg" });
        const running = type === "movie" ? { type: "series", caughtUpGroup: 1, caughtUpPart: 1028 } : { type, caughtUpPart: 1028 };
        works.push({ ...base, ...running, title: long, creator: long, engagement: "IN_PROGRESS", startedOn: "2026-01-02", partsTracked: true, size: 1150 });
        await core.putDocuments(works);
        if (type === "movie") {
          const series = (await core.documentsOf("series")).find((w: { title: string; engagement: string }) => w.title === long && w.engagement === "IN_PROGRESS");
          await core.putDocuments([1, 2].map((number) => ({ type: "cinema_group", title: "", body: "", work: series.id, number, name: "", size: number === 1 ? 1100 : 50, firstPart: 0 })));
        }
      },
      [CORE_URL, type, long] as const,
    );
    await expect(page.locator("[data-work-tile]").getByRole("button", { name: `Open ${long}`, exact: true })).toHaveCount(3);
    if (type === "movie") await expect(page.locator("[data-work-tile] [data-drawn-poster] [data-strip]")).toHaveCount(1);
    else await expect(page.locator("[data-work-tile]", { has: page.getByRole("button", { name: `Open ${long}`, exact: true }) }).locator('[data-drawn-sleeve][data-record="out"]')).toHaveCount(1);
    const row = page.getByRole("region", { name: "In progress" });
    await expect(row.locator("[data-in-progress]")).toHaveCount(7);
    await expect(row.locator("[data-in-progress]").first().getByRole("button", { name: `Open ${long}`, exact: true })).toBeVisible();
    if (type === "movie") await expect(row.locator("[data-drawn-poster] [data-strip]")).toHaveCount(1);
    const label = row.getByRole("button", { name: type === "movie" ? "S1E1029" : "Track 1029", exact: true }).locator("span");
    await expect(label).toBeVisible();
    expect(await label.evaluate((el) => el.scrollWidth - el.clientWidth), "the row's main button label is cut off").toBeLessThanOrEqual(0);
    const scroller = row.locator("[data-scroll-x]");
    expect(await scroller.evaluate((el) => el.scrollWidth > el.clientWidth), "the row scrolls sideways by itself").toBe(true);
    await openShelf(page);
    await expect(page.locator('[data-cover="outline"]')).not.toHaveCount(0);
  };
}

/**
 * The Cinema's or the Discotheque's Playlists row at its longest (#811): four
 * ranked playlists of the longest title and a long blurb, the first with four
 * works, one with none. The page unfiltered, so the row shows above the Gallery
 * and is too wide for a phone, where it scrolls sideways by itself.
 */
function mediaPlaylists(type: "movie" | "music") {
  return async (page: Page) => {
    await workLocally(page);
    const long = longText("A playlist");
    await page.evaluate(
      async ([coreUrl, type, long]) => {
        const core = await import(/* @vite-ignore */ coreUrl);
        const ids: string[] = [];
        for (let i = 0; i < 4; i++) ids.push((await core.putDocument({ type, title: long, body: "", creator: long, coverUrl: "", engagement: "UNSTARTED", addedOn: "2026-01-01" })).id);
        const playlist = type === "movie" ? "cinema_playlist" : "discotheque_playlist";
        for (let i = 0; i < 4; i++) await core.putDocument({ type: playlist, title: `${long} ${i + 1}`, body: `${long}\nand a second line`, ranked: true, workIds: i === 3 ? [] : ids });
      },
      [CORE_URL, type, long] as const,
    );
    const row = page.getByRole("region", { name: "Playlists" });
    await expect(row.getByRole("button", { name: `Open the playlist ${long} 4`, exact: true })).toBeVisible();
    await expect(row.getByRole("button", { name: "New playlist" })).toBeVisible();
    const scroller = row.locator("[data-scroll-x]");
    expect(await scroller.evaluate((el) => el.scrollWidth > el.clientWidth), "the row scrolls sideways by itself").toBe(true);
  };
}

/**
 * An opened playlist (#812), reached by pressing its card: the longest title,
 * blurb, work titles and makers, ranked. It has no address of its own. On a
 * phone every control of a work is at least 44 px each way.
 */
function openedPlaylist(type: "movie" | "music") {
  return async (page: Page) => {
    await mediaPlaylists(type)(page);
    const long = longText("A playlist");
    await page.getByRole("button", { name: `Open the playlist ${long} 1`, exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: `${long} 1`, exact: true })).toBeVisible();
    const works = page.locator("[data-playlist-work]");
    await expect(works).toHaveCount(4);
    if ((page.viewportSize()?.width ?? 0) >= 768) return;
    for (const work of await works.all()) {
      const box = await work.locator("[data-open-title]").boundingBox();
      expect(box!.height, "a work's title is at least 44 px high").toBeGreaterThanOrEqual(44);
    }
    for (const name of ["Move up", "Move down", "Remove"]) {
      const box = await works.first().getByRole("button", { name, exact: true }).boundingBox();
      expect(Math.min(box!.width, box!.height), `${name} is at least 44 px each way`).toBeGreaterThanOrEqual(44);
    }
    for (const name of ["Back", "Playlist actions"]) {
      const box = await page.getByRole("button", { name, exact: true }).boundingBox();
      expect(box!.height, `${name} is at least 44 px high`).toBeGreaterThanOrEqual(44);
    }
  };
}

/**
 * The Arcade's Gallery at its longest (#813): 500 games drawn as cases, among
 * them the longest title by the longest developer, with no cover, with one that
 * fails to load, and in progress; then its Shelf switch, as `openShelf` leaves
 * it, on the To play shelf the others are on. Unfiltered, the page opens with
 * the In progress row (#814): the long one first, its main button whole, and
 * the row too wide for the page, so it scrolls sideways by itself.
 */
async function arcadeGallery(page: Page) {
  await workLocally(page);
  const long = longText("A work on the shelf");
  await page.evaluate(
    async ([coreUrl, long]) => {
      const core = await import(/* @vite-ignore */ coreUrl);
      const base = { type: "game", body: "", engagement: "UNSTARTED", acquisition: "WANTED", addedOn: "2026-01-01", coverUrl: "", creator: "", year: 1979 };
      const works: Record<string, unknown>[] = Array.from({ length: 497 }, (_, i) => ({ ...base, title: `Work ${i + 1}` }));
      // A same-origin path that is no image: the cover fails to load, as a dead lookup link does.
      works.push({ ...base, title: long, creator: long }, { ...base, title: long, creator: long, coverUrl: "/e2e-no-such-cover.jpg" }, { ...base, title: long, creator: long, engagement: "IN_PROGRESS", startedOn: "2026-01-02" });
      // Six more in progress, so the row at the top is too wide for the page and scrolls by itself (#814).
      for (const w of works.slice(0, 6)) Object.assign(w, { engagement: "IN_PROGRESS", startedOn: "2026-01-01" });
      await core.putDocuments(works);
    },
    [CORE_URL, long] as const,
  );
  await expect(page.locator("[data-work-tile]").getByRole("button", { name: `Open ${long}`, exact: true })).toHaveCount(3);
  const row = page.getByRole("region", { name: "In progress" });
  await expect(row.locator("[data-in-progress]")).toHaveCount(7);
  await expect(row.locator("[data-in-progress]").first().getByRole("button", { name: `Open ${long}`, exact: true })).toBeVisible();
  const label = row.locator("[data-in-progress]").first().getByRole("button", { name: "Finish", exact: true }).locator("span");
  await expect(label).toBeVisible();
  expect(await label.evaluate((el) => el.scrollWidth - el.clientWidth), "the row's main button label is cut off").toBeLessThanOrEqual(0);
  const scroller = row.locator("[data-scroll-x]");
  expect(await scroller.evaluate((el) => el.scrollWidth > el.clientWidth), "the row scrolls sideways by itself").toBe(true);
  await openShelf(page);
  await expect(page.locator('[data-drawn-case][data-cover="outline"]')).not.toHaveCount(0);
}

/**
 * The Library's Nightstand at its longest (#807): an overfull plank of books
 * (two sharing slot 1, six on five slots) with the longest title and a
 * long-named Author, one long held past 60 days and still to buy; a comic with
 * a cover that fails to load; a 1,150-chapter manga one chapter from its end,
 * so its button is the widest it gets and shows it whole. The page unfiltered,
 * so the planks show above the Gallery. On a phone each plank's Author link is
 * at least 44 px each way.
 */
async function libraryNightstand(page: Page) {
  await workLocally(page);
  const long = longText("A work on the Nightstand");
  await page.evaluate(
    async ([coreUrl, long, author]) => {
      const core = await import(/* @vite-ignore */ coreUrl);
      const writer = await core.createDocument({ type: "author", title: author });
      const base = { body: "", authors: [writer.id], engagement: "UNSTARTED", acquisition: "OWNED", addedOn: "2026-01-01", slottedOn: "2026-01-01", coverUrl: "", size: 0 };
      await core.putDocuments([
        { ...base, type: "book", title: long, slot: 1, acquisition: "WANTED" },
        ...[1, 2, 3, 4, 5].map((slot) => ({ ...base, type: "book", title: `Book ${slot}`, slot })),
        { ...base, type: "comic", title: long, slot: 2, size: 12, coverUrl: "/e2e-no-such-cover.jpg" },
        { ...base, type: "manga", title: long, slot: 1, size: 1150, engagement: "IN_PROGRESS", startedOn: "2026-01-01", partsTracked: true, partCount: 1150, caughtUpPart: 1148 },
      ]);
    },
    [CORE_URL, long, longText("An Author")] as const,
  );
  await expect(page.locator("[data-plank]").getByRole("button", { name: `Open ${long}`, exact: true })).toHaveCount(3);
  const label = page.locator('[data-plank="manga"]').getByRole("button", { name: "Chapter 1149", exact: true }).locator("span");
  await expect(label).toBeVisible();
  expect(await label.evaluate((el) => el.scrollWidth - el.clientWidth), "the plank button's label is cut off").toBeLessThanOrEqual(0);
  if (page.viewportSize()!.width < 768) {
    for (const link of await page.locator("[data-plank-work]").getByRole("link").all()) {
      const box = (await link.boundingBox())!;
      expect(Math.min(box.width, box.height), "a plank's Author link is under 44 px").toBeGreaterThanOrEqual(44);
    }
  }
}

/** The longest Handoff the Lifeline extension could send (ADR 0080), to the Quote Intake — the dialog that shows it all. */
const LONG_HANDOFF = encodeHandoff(
  {
    title: longText("A page"),
    text: `${longText("A passage")}\n\n${"A selected paragraph that runs on and on. ".repeat(60)}\n\n- ${LONG_WORD}\n- ${longText("A list item")}`,
    url: `https://example.com/${LONG_WORD}/${LONG_WORD}?q=${LONG_WORD}`,
    author: longText("An author"),
    date: "2026-10-18",
  },
  "commonplace/quote",
);

/**
 * Settings → Macros over a long-named Macro whose steps carry long fixed
 * values, an asked argument, a step skipped if refused, an Add event step With a long-named Person, and a step whose Command is gone — with its editor open when `edit`.
 */
function macrosWithLongContent(edit?: boolean) {
  return async (page: Page) => {
    await workLocally(page);
    const name = longText("A Macro");
    await page.evaluate(
      async ({ coreUrl, name, title, person }) => {
        const core = await import(/* @vite-ignore */ coreUrl);
        if ((await core.allMacros()).some((m: { name: string }) => m.name === name)) return;
        const with_ = (await core.documentsOf("contacts_person")).find((p: { title: string }) => p.title === person) ?? (await core.createDocument({ type: "contacts_person", title: person }));
        await core.saveMacro({
          name,
          steps: [
            { command: "tasks/tasks.add", args: { title: { from: "fixed", value: title }, notes: { from: "asked" } } },
            { command: "shopping/shopping.add", args: { title: { from: "fixed", value: title } }, skipIfRefused: true },
            { command: "calendar/calendar.add-event", args: { title: { from: "fixed", value: title }, date: { from: "asked" }, with: { from: "fixed", value: [with_.id] } } },
            { command: `gone/${name.replace(/ /g, "")}`, args: {} },
          ],
        });
      },
      { coreUrl: CORE_URL, name, title: longText("A task"), person: longText("A Person") },
    );
    const row = page.getByRole("list", { name: "Macros" }).getByRole("button", { name }).first();
    await row.waitFor();
    if (edit) {
      await row.click();
      await page.getByRole("dialog").waitFor();
    }
  };
}

/** The Handoff page's picker with a second Workspace, long-named, so the Workspace question is asked too. */
async function pickerWithWorkspaces(page: Page) {
  await workLocally(page);
  await page.evaluate(
    async ({ coreUrl, name }) => {
      const core = await import(/* @vite-ignore */ coreUrl);
      if ((await core.allWorkspaces()).length < 2) await core.createWorkspace(name, []);
    },
    { coreUrl: CORE_URL, name: longText("A Workspace") },
  );
  await page.getByRole("combobox", { name: "Workspace" }).waitFor();
}

/**
 * A Peek (ADR 0085) of the first Document of `type`, opened over the page —
 * with, when `userField` is given, a long-labelled Field of the user's added
 * to that (built-in) type first, so it is drawn beneath the App's part.
 * `write` turns its body's writing on, as ✎ does.
 */
function peekOf(type: string, userField?: boolean, write?: boolean) {
  return async (page: Page) => {
    await workLocally(page);
    await page.evaluate(
      async ({ coreUrl, type, userField, label }) => {
        const core = await import(/* @vite-ignore */ coreUrl);
        if (userField) await core.saveDocumentType({ typeId: type, label: "Books", icon: "book", folder: "", order: 0, fields: [{ key: "lentTo", label, kind: "text" }] });
        for (let i = 0; i < 50 && userField && !core.documentType(type)?.fields.some((f: { key: string }) => f.key === "lentTo"); i++) await new Promise((r) => setTimeout(r, 100));
        const [doc] = await core.documentsOf(type);
        if (userField) await core.patchDocument(doc.id, { lentTo: label });
        core.openPeek(doc.id);
      },
      { coreUrl: CORE_URL, type, userField: !!userField, label: longText("Lent to") },
    );
    await page.getByRole("dialog").waitFor();
    if (write) {
      await page.getByRole("dialog").getByRole("button", { name: "Write", exact: true }).click();
      await page.getByRole("dialog").locator(".cm-content").waitFor();
    }
  };
}

/**
 * The first Chore's Peek with many ticks (ADR 0142): the days it was done,
 * ten of them before **Show more**, each a day and a remove button on a row.
 */
async function choreWithTicks(page: Page) {
  await workLocally(page);
  await inCore(page, async (core) => {
    const [chore] = await core.documentsOf("chore");
    if (!chore) throw new Error("The seed has no chore");
    const done = new Set(((await core.documentsOf("chore_completion")) as unknown as { choreId: string; doneOn: string }[]).filter((c) => c.choreId === chore.id).map((c) => c.doneOn));
    for (let i = 0; i < 30; i++) {
      const doneOn = core.addDays(core.todayStr(), -i * 2);
      if (!done.has(doneOn)) await core.putDocument({ type: "chore_completion", title: "", choreId: chore.id, doneOn, recordedAt: new Date().toISOString() });
    }
    core.openPeek(chore.id);
  }, null);
  await page.getByRole("dialog").getByRole("button", { name: /^Show more/ }).waitFor();
}

/**
 * A done Task's Peek (ADR 0142), long-titled: a one-time one shows its Done
 * day; a recurring one its Completed repeats, more than a page of them,
 * each with its due day and its done day.
 */
function donePeekOfTask(recurring: boolean) {
  return async (page: Page) => {
    await workLocally(page);
    await page.evaluate(
      async ({ coreUrl, title, recurring }) => {
        const core = await import(/* @vite-ignore */ coreUrl);
        const day = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
        const task = await core.putDocument({ type: "task", title, status: "active", date: recurring ? null : day(1), createdAt: day(100), completedOn: recurring ? null : day(1), recurrence: recurring ? { kind: "weekly", weekdays: [0, 1, 2, 3, 4, 5, 6] } : null, notes: "", tags: [] });
        if (recurring) for (let k = 1; k <= 12; k++) await core.putDocument({ type: "task_occurrence", title: "", taskId: task.id, sourceDate: day(7 * k), movedTo: null, completedOn: day(7 * k + 1) });
        core.openPeek(task.id);
      },
      { coreUrl: CORE_URL, title: longText("A done task"), recurring },
    );
    const peek = page.getByRole("dialog").first();
    await (recurring ? peek.getByRole("region", { name: "Completed" }).getByRole("button", { name: /^Show more/ }) : peek.getByLabel(/^Done, /)).waitFor();
  };
}

/** The Project of the page done, with no started day, so both days show and one reads "No date"; `peek` opens its Peek over the page. */
function finishedProject(peek = false) {
  return async (page: Page) => {
    await workLocally(page);
    const id = page.url().split("/").pop()!;
    await page.evaluate(
      async ({ coreUrl, id, peek }) => {
        const core = await import(/* @vite-ignore */ coreUrl);
        await core.patchDocument(id, { stage: "done", startedOn: null, endedOn: "2026-09-30" });
        if (peek) core.openPeek(id);
      },
      { coreUrl: CORE_URL, id, peek },
    );
    const scope = peek ? page.getByRole("dialog") : page;
    await expect(scope.getByRole("button", { name: "Started, No date" })).toBeVisible();
    await expect(scope.getByRole("button", { name: /^Ended, / })).toBeVisible();
  };
}

/** The edit dialog of a reached Milestone of the page's Project, with its Reached day. */
async function reachedMilestoneDialog(page: Page) {
  await workLocally(page);
  const id = page.url().split("/").pop()!;
  await page.evaluate(
    async ({ coreUrl, id, title }) => {
      const core = await import(/* @vite-ignore */ coreUrl);
      await core.putDocument({ type: "project_milestone", title, body: "", project: id, rank: -1, reachedOn: "2026-09-30" });
    },
    { coreUrl: CORE_URL, id, title: longText("Milestone") },
  );
  // Ranked first, so its menu is the page's first, once the page shows it.
  await expect(page.getByTitle("Reached 2026-09-30").first()).toBeVisible();
  await page.getByRole("button", { name: "Milestone options" }).first().click();
  await page.getByRole("menuitem", { name: "Edit" }).click();
  await expect(page.getByRole("dialog").getByRole("button", { name: /^Reached, / })).toBeVisible();
}

/** A Peek of a Document of `type` with a People field (`key`) holding the seed's long-named Person (its chip, #446, #447). */
function peekWithPerson(type: string, key: string) {
  return async (page: Page) => {
    await workLocally(page);
    const personTitle: string = await page.evaluate(async ({ coreUrl, type, key }) => {
      const core = await import(/* @vite-ignore */ coreUrl);
      const [doc] = await core.documentsOf(type);
      const people: { id: string; title: string }[] = await core.documentsOf("contacts_person");
      const person = people.reduce((a, b) => (b.title.length > a.title.length ? b : a));
      await core.patchDocument(doc.id, { [key]: [person.id] });
      core.openPeek(doc.id);
      return person.title;
    }, { coreUrl: CORE_URL, type, key });
    await page.getByRole("dialog").waitFor();
    await page.getByRole("dialog").getByRole("button", { name: `Remove ${personTitle}`, exact: true }).waitFor();
  };
}

/**
 * An Exchange (ADR 0131) with many long-named People and the longest body a
 * person could type, so its derived title runs long; with `peek`, its Peek
 * opened (With's chips wrapping, the body below), else the Log an exchange
 * dialog opened from a Person's page with them all in With and the body typed.
 */
function longExchange(peek: boolean) {
  return async (page: Page) => {
    await workLocally(page);
    const body = Array.from({ length: 40 }, (_, i) => `${longText(`Line ${i + 1} of what was said`)}.`).join("\n\n");
    const { exchangeId, names } = await inCore(
      page,
      async (core, a: { names: string[]; body: string }) => {
        const ids: string[] = [];
        for (const title of a.names) ids.push((await core.createDocument({ type: "contacts_person", title })).id as string);
        const x = await core.createDocument({ type: "contacts_exchange", title: "", body: a.body, fields: { kind: "video", date: core.todayStr(), with: ids } });
        return { exchangeId: x.id as string, names: a.names };
      },
      { names: Array.from({ length: 8 }, (_, i) => longText(`Exchange person ${i + 1}`)), body },
    );
    if (peek) {
      await inCore(page, async (core, id: string) => void core.openPeek(id), exchangeId);
      await expect(page.getByRole("dialog").getByRole("button", { name: `Remove ${names[7]}`, exact: true })).toBeVisible();
      return;
    }
    await page.getByRole("button", { name: "Log exchange" }).click();
    const dialog = page.getByRole("dialog", { name: "Log an exchange" });
    await dialog.getByLabel("What was said").fill(body);
    await expect(dialog.getByRole("button", { name: "Save", exact: true })).toBeEnabled();
  };
}

/**
 * Last time (ADR 0131) on a Person's page: the longest text a person could type
 * in an Exchange's body (long lines, an unbroken word) with them, clamped to four
 * lines above the Timeline; the page's own Person is the seeded one.
 */
async function longLastTime(page: Page) {
  await workLocally(page);
  const id = new URL(page.url()).pathname.split("/").pop()!;
  const body = [`${longText("What she said")}.`, ...Array.from({ length: 40 }, (_, i) => `${longText(`Line ${i + 1} of what she said`)}.`)].join("\n");
  await inCore(page, async (core, a: { id: string; body: string }) => void (await core.createDocument({ type: "contacts_exchange", title: "", body: a.body, fields: { kind: "letter", date: core.todayStr(), with: [a.id] } })), { id, body });
  await expect(page.getByRole("region", { name: "Last time" })).toBeVisible();
}

/**
 * An attached blocker's Peek (#497): "Before <Event>" over an Event with the
 * longest title a person could type, and its Detach beside it.
 */
async function attachedBlockerPeek(page: Page) {
  await workLocally(page);
  await page.evaluate(
    async ({ coreUrl, title }) => {
      const core = await import(/* @vite-ignore */ coreUrl);
      const ev = await core.putDocument({ type: "event", title, date: "2025-11-10", endDate: null, start: "11:00", end: "12:00", notes: "", tags: [] });
      const b = await core.putDocument({ type: "time_blocker", title: "Travel 30", date: "2025-11-10", endDate: "2025-11-10", weekdays: [], start: "10:30", end: "11:00", active: true, color: null, tags: [], attachedTo: ev.id, side: "before" });
      core.openPeek(b.id);
    },
    { coreUrl: CORE_URL, title: longText("Dentist") },
  );
  await page.getByRole("dialog").getByRole("button", { name: "Detach" }).waitFor();
}

/**
 * The first book given the longest synopsis, series and original title a
 * person could type (the seed's `library.add` keeps only its title), then —
 * with `peek` — its Peek opened over the page, as a phone sees it.
 */
function longBook(peek: boolean) {
  return async (page: Page) => {
    await workLocally(page);
    await page.evaluate(
      async ({ coreUrl, peek, long, word, days }) => {
        const core = await import(/* @vite-ignore */ coreUrl);
        const [doc] = await core.documentsOf("book");
        await core.patchDocument(doc.id, { synopsis: `${long}\n\n${word}${word} ${long}`, series: long, seriesNumber: 12.5, originalTitle: long, originalLanguage: word });
        // Its days too, so the Peek draws all three day fields.
        if (peek) await core.patchDocument(doc.id, days);
        if (peek) core.openPeek(doc.id);
      },
      { coreUrl: CORE_URL, peek, long: longText("A synopsis"), word: LONG_WORD, days: { engagement: "DONE", acquisition: "OWNED", startedOn: "2026-09-30", ...HISTORY_DAYS } },
    );
    if (peek) await page.getByRole("dialog").waitFor();
    else await expect(page.getByLabel("Synopsis")).toHaveValue(new RegExp(`^${longText("A synopsis")}`));
  };
}

/**
 * The Work page open on a work in progress (ADR 0140): the work turned in
 * progress with no cover (and `fields`, a long run), so its medium's Player
 * shows in place of the cover with the main button under it (in the Phone dock
 * on a phone); then `then`.
 */
function workInProgress(fields: Record<string, unknown> = {}, then?: (page: Page) => Promise<void>) {
  return async (page: Page) => {
    await workLocally(page);
    await page.evaluate(
      async ({ coreUrl, fields }) => {
        const core = await import(/* @vite-ignore */ coreUrl);
        const id = location.pathname.split("/").pop();
        await core.patchDocument(id, { engagement: "IN_PROGRESS", startedOn: "2026-01-01", coverUrl: "", ...fields });
      },
      { coreUrl: CORE_URL, fields },
    );
    await expect(page.locator("[data-work-player]")).toBeVisible();
    await then?.(page);
  };
}

/**
 * A Person page with Addresses as long as a person could type (#418): a long
 * label and text, one current with no place found and one former.
 */
async function longAddresses(page: Page) {
  await workLocally(page);
  await page.evaluate(
    async ({ coreUrl, long, word }) => {
      const core = await import(/* @vite-ignore */ coreUrl);
      const [doc] = await core.documentsOf("contacts_person");
      const at = (id: string, former: boolean, lat?: number) => ({ id, label: `${long} ${word}`, text: `${long}\n${word}${word} ${long}`, former, ...(lat === undefined ? {} : { lat, lon: 2 }) });
      await core.patchDocument(doc.id, { addresses: [at("a1", false, 48.8), at("a2", false), at("a3", true, 1)] });
    },
    { coreUrl: CORE_URL, long: longText("An address"), word: LONG_WORD },
  );
  await expect(page.getByTestId("address")).toHaveCount(3);
}

/**
 * The seeded Place at its longest (ADR 0128): a Kind renamed as long as a
 * person could type, long aliases, Tags and address, on the map, and a Day
 * linking to it with an unlinked mention beside.
 */
async function seedLongPlace(page: Page) {
  await workLocally(page);
  await inCore(
    page,
    async (core, a: { long: string; word: string; address: string }) => {
      const [doc] = await core.documentsOf("atlas_place");
      await core.saveFieldOptions("atlas_place", "kind", [{ value: "restaurant", label: `${a.long} ${a.word}` }]);
      await core.patchDocument(doc!.id, { kind: "restaurant", aliases: [`${a.long} ${a.word}`, a.word], tags: [`${a.word}-tag`], address: `${a.address} ${a.word}`, geo: [43.3, 5.4] });
      await core.createDocument({ type: "daily", title: "2001-03-04", body: `Lunch at [[${doc!.title}]]. ${doc!.title} again ${a.long}.` });
      // Its timeline and Visited: a long-titled Event that happened, and one ahead of the Today line.
      await core.createDocument({ type: "event", title: `${a.long} ${a.word}`, fields: { date: "2001-03-05", at: doc!.id } });
      await core.createDocument({ type: "event", title: `${a.word} ${a.long}`, fields: { date: core.addDays(core.todayStr(), 30), at: doc!.id } });
    },
    { long: longText("A kind"), word: LONG_WORD, address: longText("An address") },
  );
}

/** The Places screen and a Place page at their longest: the seeded Place, its Kind's long name shown. */
async function longPlaces(page: Page) {
  await seedLongPlace(page);
  await expect(page.getByText(/^A kind/).first()).toBeVisible();
}

/**
 * Add place with Here's list open (#501): a granted, faked position, and Photon's
 * reverse lookup answering with places as long as a name and address could be.
 */
async function openHere(page: Page) {
  await page.context().grantPermissions(["geolocation"]);
  await page.context().setGeolocation({ latitude: 43.29, longitude: 5.37 });
  await page.route(/^https:\/\/(?!localhost)/, (route) => {
    if (!route.request().url().startsWith("https://photon.komoot.io/reverse")) return route.abort();
    const poi = (n: number) => ({ geometry: { coordinates: [5.37, 43.29] }, properties: { osm_key: "amenity", name: `${longText(`A place ${n}`)} ${LONG_WORD}`, street: `${longText("A street")} ${LONG_WORD}`, city: "Marseille", country: "France" } });
    return route.fulfill({ json: { features: [poi(1), poi(2)] } });
  });
  await longPlaces(page);
  await page.getByRole("button", { name: "Add place", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Add a place" });
  await dialog.getByRole("button", { name: "Here", exact: true }).click();
  await expect(dialog.getByRole("group", { name: "Places here" }).getByRole("button", { name: "Just here" })).toBeVisible();
}

/** The Map with the long Place on it and its Kind's long name in the Kind filter. */
async function longWorld(page: Page) {
  await seedLongPlace(page);
  await expect(page.getByRole("button", { name: /^Places 1$/ })).toBeVisible();
}

/**
 * A Person page with the Add a tie dialog open and a long-named Person picked
 * (ADR 0130): the preset chips under the question wrap, never scroll.
 */
async function tieDialogWithLongPerson(page: Page) {
  await workLocally(page);
  await inCore(page, async (core, a: { long: string; word: string }) => void (await core.createDocument({ type: "contacts_person", title: `${a.long} ${a.word}` })), { long: longText("Another person"), word: LONG_WORD });
  await page.getByRole("region", { name: "Ties" }).getByRole("button", { name: "Add tie" }).click();
  const dialog = page.getByRole("dialog", { name: "Add a tie" });
  await dialog.getByRole("combobox").fill("Another person");
  await page.getByRole("option", { name: /^Another person/ }).click();
  await expect(dialog.getByRole("button", { name: "cousin", exact: true })).toBeVisible();
}

/**
 * A Person page whose Ties card has a suggestion pending (ADR 0130): a long-named
 * parent of this Person and of a long-named other, so the other is suggested as a
 * sibling and the Suggested row holds two long names.
 */
async function tiesWithLongSuggestion(page: Page) {
  await workLocally(page);
  const personId = new URL(page.url()).pathname.split("/").pop()!;
  await inCore(
    page,
    async (core, a: { personId: string; long: string; word: string }) => {
      const parent = await core.createDocument({ type: "contacts_person", title: `${a.long} parent ${a.word}` });
      const other = await core.createDocument({ type: "contacts_person", title: `${a.long} sibling ${a.word}` });
      for (const child of [a.personId, other.id]) await core.putDocument({ type: "contacts_tie", title: "", a: parent.id, b: child, labelA: "mother", labelB: "daughter", kind: "parent" } as never);
    },
    { personId, long: longText("Suggested person"), word: LONG_WORD },
  );
  await expect(page.getByRole("region", { name: "Ties" }).getByRole("group", { name: "Suggested" })).toBeVisible();
}

/**
 * The seeded Household (its title as long as a person could type) holding
 * every seeded Person, and a second as long, so a Person's page names two
 * Households and the Household's page lists its members (ADR 0117).
 */
async function longHouseholds(page: Page) {
  await workLocally(page);
  await inCore(
    page,
    async (core, a: { long: string }) => {
      const people = await core.documentsOf("contacts_person");
      const members = people.map((p) => ({ personId: p.id }));
      const [seeded] = await core.documentsOf("contacts_household");
      await core.patchDocument(seeded!.id, { members });
      await core.putDocument({ type: "contacts_household", title: a.long, aliases: [], members, tags: [] });
    },
    { long: longText("Another household") },
  );
}

/**
 * The seeded Household with a former member: the Households' first Person
 * given an until day long past, so the page lists them apart, with their
 * days (ADR 0117). Run after `longHouseholds`.
 */
async function formerMember(page: Page) {
  await inCore(page, async (core) => {
    for (const h of await core.documentsOf("contacts_household")) {
      const [first, ...rest] = h.members as { personId: string }[];
      await core.patchDocument(h.id, { members: [{ ...first!, since: "1990-01-01", until: "2001-02-03" }, ...rest] });
    }
  }, undefined);
  await expect(page.getByRole("group", { name: "Former members" }).getByTestId("member")).toHaveCount(1);
}

/** A Relationship as long as a person could type, so the People filter row holds a long toggle. */
async function longRelationship(page: Page) {
  await workLocally(page);
  await inCore(
    page,
    async (core, a: { long: string }) => {
      const [doc] = await core.documentsOf("contacts_person");
      await core.patchDocument(doc!.id, { relationship: `${a.long} ${a.long}` });
    },
    { long: longText("A relationship") },
  );
  await expect(page.getByText(/^A relationship/).first()).toBeVisible();
}

async function longContactDetails(page: Page) {
  await workLocally(page);
  const id = new URL(page.url()).pathname.split("/").pop()!;
  const long = LONG_WORD;
  await inCore(
    page,
    async (core, a: { id: string; long: string }) => {
      await core.patchDocument(a.id, {
        contactDetails: [
          { id: "c1", label: a.long, kind: "phone", value: `+33 ${"6 12 34 56 78 ".repeat(12)}`, former: false },
          { id: "c2", label: `Email ${a.long}`, kind: "email", value: `${a.long}@${a.long}.example.org`, former: false },
          { id: "c3", label: a.long, kind: "handle", value: `https://instagram.com/${a.long}`, former: false },
          { id: "c4", label: a.long, kind: "handle", value: `@${a.long}`, former: true },
        ],
      });
    },
    { id, long },
  );
  await expect(page.getByText(`Email ${long}`)).toBeVisible();
}

/**
 * A Provision's Peek with its "Expires" Date picker open (ADR 0087): the
 * calendar sits inside the viewport and nothing scrolls sideways, at phone
 * width too; the layout check then covers the popover itself.
 */
async function datePickerOpen(page: Page) {
  await peekOf("provision")(page);
  await page.getByRole("dialog").getByLabel("Expires (check by)").click();
  await calendarFits(page);
}

/** A type's reports over two dates (From set), with To's calendar open over the page. */
async function reportToOpen(page: Page) {
  await workLocally(page);
  await showPhoneFilters(page, "Dates", datePickerLabelled(page, "To"));
  await datePickerLabelled(page, "To").click();
  await calendarFits(page);
}

/** The open Date picker's calendar sits inside the viewport and scrolls nothing sideways. */
async function calendarFits(page: Page) {
  const calendar = openCalendar(page);
  await expect(calendar).toBeVisible();
  const fit = await calendar.evaluate((el) => {
    const r = el.getBoundingClientRect();
    return { left: r.left, right: r.right, width: innerWidth, scroll: document.documentElement.scrollWidth };
  });
  expect(fit.left).toBeGreaterThanOrEqual(0);
  expect(fit.right).toBeLessThanOrEqual(fit.width);
  expect(fit.scroll).toBeLessThanOrEqual(fit.width);
}

/**
 * The Time blocker dialog with its Start Time field's list open: the quarter
 * hours sit inside the viewport and nothing scrolls sideways, at phone width
 * too; the layout check then covers the list itself.
 */
async function timeListOpen(page: Page) {
  await workLocally(page);
  await page.getByRole("button", { name: "New blocker" }).click();
  await page.getByRole("dialog").getByRole("combobox", { name: "Start" }).click();
  const list = page.getByRole("listbox", { name: "Times" });
  await expect(list.getByRole("option", { selected: true })).toBeInViewport();
  const fit = await list.evaluate((el) => {
    const r = el.getBoundingClientRect();
    return { left: r.left, right: r.right, bottom: r.bottom, width: innerWidth, height: innerHeight, scroll: document.documentElement.scrollWidth };
  });
  expect(fit.left).toBeGreaterThanOrEqual(0);
  expect(fit.right).toBeLessThanOrEqual(fit.width);
  expect(fit.bottom).toBeLessThanOrEqual(fit.height);
  expect(fit.scroll).toBeLessThanOrEqual(fit.width);
}

/**
 * An empty hour of the Schedule opens the Event dialog there (#539), a very long
 * title typed: the Form, then "Or place here" with the seeded long-named Blocker
 * template and unplaced work, full screen on a phone and centred on the desk.
 */
const QUICK_ADD_DAY = "2031-01-06";
/**
 * The Calendar's Filter, open over the Week (a sheet on a phone), with the
 * seed's longest Tag chosen: a long Tag wraps, and the kind switches and the
 * pinned Done and Clear stay inside the panel.
 */
async function calendarFilterOpen(page: Page) {
  await workLocally(page);
  await page.getByRole("button", { name: "Filter", exact: true }).click();
  const filter = page.getByRole("dialog", { name: "Filter" });
  await filter.getByRole("combobox", { name: "Filter by tag" }).click();
  await page.getByRole("option").first().click();
  await expect(filter.getByRole("checkbox", { name: "Events", exact: true })).toBeVisible();
  await expect(filter.getByRole("button", { name: "Clear", exact: true })).toBeVisible();
}

async function quickAddOpen(page: Page) {
  await workLocally(page);
  // A day far ahead, clear of the seeded Events, so the tap lands on an empty hour.
  const column = page.locator(`[data-col="${QUICK_ADD_DAY}"]`);
  await expect(column).toBeVisible();
  const position = { x: 20, y: 2 * 56 + 10 };
  if ((page.viewportSize()?.width ?? 1280) < 768) await column.tap({ position });
  else await column.dblclick({ position });
  const dialog = page.getByRole("dialog", { name: "New event" });
  await dialog.getByRole("textbox", { name: "Title" }).fill(longText("A new event"));
  const place = dialog.getByRole("group", { name: "Or place here" });
  await expect(place.getByText("Blocker templates", { exact: true })).toBeVisible();
  await expect(place.getByText("Unplaced work", { exact: true })).toBeVisible();
}

/**
 * An Event on the Week, clicked: its Peek (#536) — the Event Form with the
 * longest title, notes and With a person could give it, opened from the hours
 * (a bottom sheet on a phone, with the Event scrolled above it).
 */
const PEEK_DAY = "2031-01-07";
async function eventPeekFromSchedule(page: Page) {
  await workLocally(page);
  const title: string = await page.evaluate(
    async ({ coreUrl, day, title, notes }) => {
      const core = await import(/* @vite-ignore */ coreUrl);
      const people: { id: string; title: string }[] = await core.documentsOf("contacts_person");
      const person = people.reduce((a, b) => (b.title.length > a.title.length ? b : a));
      await core.putDocument({ type: "event", title, notes, date: day, endDate: null, start: "10:00", end: "11:00", tags: [], with: [person.id] });
      return title;
    },
    { coreUrl: CORE_URL, day: PEEK_DAY, title: longText("An event"), notes: longText("Its notes") },
  );
  await page.locator(`[data-col="${PEEK_DAY}"] [data-focus-key]`).filter({ hasText: title }).first().click();
  const peek = page.getByRole("dialog", { name: title, exact: true });
  await expect(peek.getByRole("combobox", { name: "Start" })).toBeVisible();
}

/**
 * A Task's Time block on the Week, clicked: the Task's Peek (#537) with the
 * block's timing above its Form, the longest title and notes a person could give it.
 */
async function taskPeekFromBlock(page: Page) {
  await workLocally(page);
  const title: string = await page.evaluate(
    async ({ coreUrl, day, title, notes }) => {
      const core = await import(/* @vite-ignore */ coreUrl);
      const task = await core.putDocument({ type: "task", title, status: "active", date: day, completedOn: null, recurrence: null, notes, tags: [], estimate: 90 });
      await core.addTimeBlock("tasks", task.id, day, { start: "14:00", end: "15:30" });
      return title;
    },
    { coreUrl: CORE_URL, day: PEEK_DAY, title: longText("A task"), notes: longText("Its notes") },
  );
  await page.locator(`[data-col="${PEEK_DAY}"] [data-focus-key]`).filter({ hasText: title }).first().click();
  const peek = page.getByRole("dialog", { name: title, exact: true });
  await expect(peek.getByRole("region", { name: "Time block" }).getByRole("button", { name: "Remove block" })).toBeVisible();
}

/**
 * Upcoming with a work row: a Task with the longest title a person could give it,
 * on the day after tomorrow, and a Time block for it tomorrow — its row has the
 * block's time, the title, a tick and "→ its day" (ADR 0151).
 */
async function upcomingWithWork(page: Page) {
  await workLocally(page);
  const title: string = await page.evaluate(
    async ({ coreUrl, blockDay, day, title }) => {
      const core = await import(/* @vite-ignore */ coreUrl);
      const task = await core.putDocument({ type: "task", title, status: "active", date: day, completedOn: null, recurrence: null, notes: "", tags: [], estimate: 90 });
      await core.addTimeBlock("tasks", task.id, blockDay, { start: "14:00", end: "15:30" });
      return title;
    },
    { coreUrl: CORE_URL, blockDay: dayFromToday(1), day: dayFromToday(2), title: longText("A task") },
  );
  await expect(page.getByRole("button", { name: `Complete ${title}`, exact: true })).toBeVisible();
  await expect(page.getByRole("button").filter({ hasText: title }).getByText(/^→ /)).toBeVisible();
}

/**
 * A Task's chip on the Month, clicked: the Task's Peek with its Time block
 * section carrying the chip's actions (Complete, Push, Move to day…, Unplace) —
 * a phone's way to them — and the longest title a person could give it.
 */
async function taskPeekFromMonthChip(page: Page) {
  await workLocally(page);
  const title: string = await page.evaluate(
    async ({ coreUrl, day, title }) => {
      const core = await import(/* @vite-ignore */ coreUrl);
      await core.putDocument({ type: "task", title, status: "active", date: day, completedOn: null, recurrence: null, notes: "", tags: [], estimate: 90 });
      return title;
    },
    { coreUrl: CORE_URL, day: PEEK_DAY, title: longText("A task") },
  );
  await page.locator("[data-focus-key]").filter({ hasText: title }).first().click();
  const peek = page.getByRole("dialog", { name: title, exact: true });
  await expect(peek.getByRole("region", { name: "Time block" }).getByRole("button", { name: "Move to day…" })).toBeVisible();
}

/**
 * A one-off Time blocker's band on the Week, clicked: its Peek (#538) with the
 * band's timing above, the longest title a person could give it.
 */
async function blockerPeekFromBand(page: Page) {
  await workLocally(page);
  const title: string = await page.evaluate(
    async ({ coreUrl, day, title }) => {
      const core = await import(/* @vite-ignore */ coreUrl);
      await core.putDocument({ type: "time_blocker", title, date: day, endDate: day, weekdays: [], start: "08:00", end: "10:00", color: null, active: true, tags: [] });
      return title;
    },
    { coreUrl: CORE_URL, day: PEEK_DAY, title: longText("A blocker") },
  );
  await page.locator(`[data-col="${PEEK_DAY}"]`).getByLabel(title, { exact: false }).click();
  const peek = page.getByRole("dialog", { name: title, exact: true });
  await expect(peek.getByRole("region", { name: "Timing" }).getByRole("button", { name: "Delete blocker" })).toBeVisible();
}

/**
 * A Calendar subscription's item on the Week, clicked: its read-only card
 * (#538) with the longest title, place and subscription name.
 */
async function icalCardFromSchedule(page: Page) {
  await workLocally(page);
  const title: string = await page.evaluate(
    async ({ coreUrl, day, title, where, sub }) => {
      const core = await import(/* @vite-ignore */ coreUrl);
      const id = core.newId() as string;
      const d = day.replaceAll("-", "");
      const body = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//e2e//EN", "BEGIN:VEVENT", `UID:${id}@e2e`, `DTSTAMP:${d}T000000`, `DTSTART:${d}T110000`, `DTEND:${d}T120000`, `SUMMARY:${title}`, `LOCATION:${where}`, "END:VEVENT", "END:VCALENDAR"].join("\r\n");
      const fetchedAt = new Date().toISOString();
      await core.db().collection("_source_cache").put({ id, updatedAt: fetchedAt, deleted: 0, fetchedAt, ok: true, status: 200, contentType: "text/calendar", body });
      await core.putDocument({ id, type: "window", kind: "ical", title: sub, url: "https://example.invalid/cal.ics", refreshMinutes: 1440, color: "blue", tags: [] });
      return title;
    },
    { coreUrl: CORE_URL, day: PEEK_DAY, title: longText("A subscribed event"), where: longText("A place"), sub: longText("A subscription") },
  );
  await page.locator(`[data-col="${PEEK_DAY}"] [data-focus-key]`).filter({ hasText: title }).first().click();
  await expect(page.getByRole("dialog", { name: title, exact: true })).toBeVisible();
}

/** What Android's share sheet would open (the manifest's GET share target): no title, a long text with a long URL buried in it. */
const LONG_SHARE = `/handoff?${new URLSearchParams({ text: `${longText("A shared passage")} https://${LONG_WORD.slice(0, 60)}.example.org/${LONG_WORD} ${longText("And more")}` })}`;

/** The share sheet's Handoff, saved as a Task: the done state that offers to open it or go back. */
async function sharedAndSaved(page: Page) {
  await workLocally(page);
  await page.getByRole("combobox", { name: "Intake" }).click();
  await page.getByRole("option", { name: "Task", exact: true }).click();
  await page.getByRole("button", { name: "Open the Task" }).click();
  await page.getByRole("dialog", { name: "New task" }).getByRole("button", { name: "Add task" }).click();
  await page.getByRole("button", { name: "Go back" }).waitFor();
}

/**
 * Today's Day naming a seeded Person with a very long title (of the seeded
 * type with a very long label), that name selected and the Selection menu
 * open: Link first, then every Intake under its Module. A second Person, also
 * very long, is there for "Link to…" to find.
 */
async function openSelectionMenu(page: Page) {
  await workLocally(page);
  const name = await page.evaluate(
    async ({ coreUrl, name, other }) => {
      const core = await import(/* @vite-ignore */ coreUrl);
      const pad = (n: number) => String(n).padStart(2, "0");
      const now = new Date();
      const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
      let day: { id: string } | undefined;
      for (let i = 0; i < 40 && !day; i++) {
        day = ((await core.documentsOf("daily")) as { id: string; title: string }[]).find((d) => d.title === today);
        if (!day) await new Promise((r) => setTimeout(r, 100));
      }
      await core.createDocument({ type: "e2eperson", title: name });
      await core.createDocument({ type: "e2eperson", title: other });
      await core.patchDocument(day!.id, { body: `Met ${name} today.` });
      return name;
    },
    { coreUrl: CORE_URL, name: longText("Selected person"), other: longText("Linked person") },
  );
  const body = page.locator(".cm-content");
  await expect(body).toContainText(name);
  await selectText(body, name);
  await page.getByRole("button", { name: "Selection menu" }).click();
  await expect(page.getByRole("dialog", { name: "Selection menu" }).getByRole("option").first()).toContainText("Link to Selected person");
}

/**
 * Today's Day with a link to a very long name that has no page, opened from
 * reading mode: the offer of what to make of it (#907), its title wrapping and
 * the seeded types' very long labels ending with an ellipsis. On a phone each
 * choice is at least 44px to touch.
 */
async function openLinkOffer(page: Page) {
  await workLocally(page);
  const name = longText("Unmade link");
  await page.evaluate(
    async ({ coreUrl, name }) => {
      const core = await import(/* @vite-ignore */ coreUrl);
      const pad = (n: number) => String(n).padStart(2, "0");
      const now = new Date();
      const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
      let day: { id: string } | undefined;
      for (let i = 0; i < 40 && !day; i++) {
        day = ((await core.documentsOf("daily")) as { id: string; title: string }[]).find((d) => d.title === today);
        if (!day) await new Promise((r) => setTimeout(r, 100));
      }
      await core.patchDocument(day!.id, { body: `Met [[${name}]] today.` });
    },
    { coreUrl: CORE_URL, name },
  );
  await expect(page.locator(".cm-wikilink-unresolved")).toBeVisible();
  await page.getByRole("button", { name: /Reading mode/ }).click();
  await page.locator("a.wikilink-unresolved").click();
  const options = page.getByRole("dialog", { name: `Make “${name}”` }).getByRole("option");
  await expect(options.first()).toContainText("Thought");
  if ((page.viewportSize()?.width ?? 0) < 768) {
    // Polled: the dialog zooms in as it opens, so its rows are a little short for a moment.
    for (const o of await options.all()) await expect.poll(async () => (await o.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  }
}

/** Settings → Keys with a live binding on the longest chord and a dead one whose Command id is one unbroken word. */
async function seedKeyBindings(page: Page) {
  await workLocally(page);
  await page.evaluate(
    async ({ coreUrl, dead }) => {
      const core = await import(/* @vite-ignore */ coreUrl);
      const c = core.allCommands().find((x: { dialog?: unknown }) => x.dialog);
      await core.saveKeyBinding({ key: "Mod+Alt+Shift+ArrowRight", command: `${c.appId}/${c.id}` });
      await core.put("key_bindings", { id: "e2edeadbinding1", key: "Mod+Alt+Shift+Backspace", command: dead });
    },
    { coreUrl: CORE_URL, dead: `${LONG_WORD}/${LONG_WORD}` },
  );
  await expect(page.getByText("Dead")).toBeVisible();
}

/** The bind dialog over a key already taken: its error names the Command that holds it. */
async function bindTakenKey(page: Page) {
  await seedKeyBindings(page);
  await page.getByRole("button", { name: "Bind a key" }).click();
  const dialog = page.getByRole("dialog", { name: "Bind a key" });
  await dialog.getByRole("button", { name: "Key", exact: true }).press("Control+Alt+Shift+ArrowRight");
  await expect(dialog.getByText(/is taken by/)).toBeVisible();
}

/** An unwritten date's page once written Days lie on both sides: "Start writing" and the links to them (#208). */
async function seedWrittenNeighbours(page: Page) {
  await workLocally(page);
  await page.evaluate(async (coreUrl) => {
    const core = await import(/* @vite-ignore */ coreUrl);
    await core.createDocument({ type: "daily", title: "2001-02-04", body: "Marie wrote back." });
    await core.createDocument({ type: "daily", title: "2001-03-13", body: "Rain." });
  }, CORE_URL);
  await expect(page.getByRole("link", { name: /^Next written Day/ })).toBeVisible();
}

/** The ISO week key (`2026-W42`) of a local day `YYYY-MM-DD`: the week belongs to the year of its Thursday. */
function isoWeekKey(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  const at = new Date(Date.UTC(y!, m! - 1, d!));
  at.setUTCDate(at.getUTCDate() + 3 - ((at.getUTCDay() + 6) % 7));
  const week = Math.floor((at.getTime() - Date.UTC(at.getUTCFullYear(), 0, 1)) / 86400000 / 7) + 1;
  return `${at.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

/**
 * Reviews with a shelf (ADR 0148): this week's review and a past one written with the longest
 * words, and a written Day in the week between, so the shelf holds a written and an unwritten row.
 */
async function seedReviews(page: Page) {
  await workLocally(page);
  const [now, past, between] = [isoWeekKey(dayFromToday(0)), isoWeekKey(dayFromToday(-14)), dayFromToday(-7)];
  await page.evaluate(
    async ({ coreUrl, long, now, past, between }) => {
      const core = await import(/* @vite-ignore */ coreUrl);
      await core.createDocument({ type: "week", title: now, body: `## How the week went\n${long}` });
      await core.createDocument({ type: "week", title: past, body: `## How the week went\n${long}` });
      await core.createDocument({ type: "daily", title: between, body: long });
    },
    { coreUrl: CORE_URL, long: longText("review"), now, past, between },
  );
  await expect(page.getByRole("region", { name: "Past reviews" }).getByText("not written").first()).toBeVisible();
}

/** A Memory dated today with the longest title, so today's Day shows it in the Memories panel. */
async function seedDayMemory(page: Page) {
  await workLocally(page);
  await page.evaluate(
    async ({ coreUrl, long }: { coreUrl: string; long: string }) => {
      const core = await import(/* @vite-ignore */ coreUrl);
      await core.createDocument({ type: "memories_memory", title: long, folder: "Memories", fields: { date: core.todayStr(), about: [] } });
    },
    { coreUrl: CORE_URL, long: longText("memory") },
  );
  // Below `lg` the Day's margin is a Sheet, opening on its Links.
  const margin = page.getByRole("button", { name: /^Margin/ });
  if (await margin.isVisible()) await margin.click();
  await expect(page.getByRole("region", { name: "Memories" })).toBeVisible();
}

/** Remember in the Memories place, bringing back a long-titled Memory from the past. */
async function openRemember(page: Page) {
  await workLocally(page);
  await page.evaluate(
    async ({ coreUrl, long }: { coreUrl: string; long: string }) => {
      const core = await import(/* @vite-ignore */ coreUrl);
      // Two, so Another shows.
      for (const date of ["2001-01-15", "2000-01-15"]) await core.createDocument({ type: "memories_memory", title: `${long} ${date}`, folder: "Memories", fields: { date, about: [] } });
    },
    { coreUrl: CORE_URL, long: longText("memory") },
  );
  await page.getByRole("button", { name: "Remember" }).click();
  await expect(page.getByRole("dialog", { name: "Remember" }).getByRole("link", { name: new RegExp(longText("memory").slice(0, 20)) })).toBeVisible();
}

/** A Memory with no photo whose title is one unbroken word: its tile shows the title as its picture (#884). */
async function seedPhotolessMemory(page: Page) {
  await workLocally(page);
  await page.evaluate(
    async ({ coreUrl, word }: { coreUrl: string; word: string }) => {
      const core = await import(/* @vite-ignore */ coreUrl);
      await core.createDocument({ type: "memories_memory", title: `${word}${word}`, folder: "Memories", fields: { date: core.todayStr(), about: [] } });
    },
    { coreUrl: CORE_URL, word: LONG_WORD },
  );
  await expect(page.getByRole("link", { name: new RegExp(LONG_WORD.slice(0, 20)) }).first()).toBeVisible();
}

/** Three Memories sharing the longest title, in three folders, a day apart; the middle one's page opens, saying "2 of 3 with this title", with a long-titled Memory before and after it in its foot (#884). */
async function openSharedTitleMemory(page: Page) {
  await workLocally(page);
  const id = await page.evaluate(
    async ({ coreUrl, long }: { coreUrl: string; long: string }) => {
      const core = await import(/* @vite-ignore */ coreUrl);
      await core.createDocument({ type: "memories_memory", title: long, folder: "Memories", fields: { date: "2001-01-14", about: [] } });
      await core.createDocument({ type: "memories_memory", title: long, folder: "Memories/Later", fields: { date: "2001-01-16", about: [] } });
      return (await core.createDocument({ type: "memories_memory", title: long, folder: "Memories/Elsewhere", fields: { date: "2001-01-15", about: [] } })).id as string;
    },
    { coreUrl: CORE_URL, long: longText("memory") },
  );
  await page.goto(`/app/journal/memories/${id}`);
  // The page loads again, so the signed-out dialog comes back over it.
  await workLocally(page);
  await expect(page.getByText("2 of 3 with this title")).toBeVisible();
  // A clipping box upstream hides what spills off the foot, so its links are measured against it.
  const foot = page.getByRole("navigation", { name: "Day and Memories before and after" });
  const edge = (await foot.boundingBox())!;
  for (const link of await foot.getByRole("link").all()) {
    const box = (await link.boundingBox())!;
    expect(box.x + box.width, "each link of the foot ends inside it").toBeLessThanOrEqual(edge.x + edge.width + 1);
  }
  expect(edge.x + edge.width, "the foot ends inside the screen").toBeLessThanOrEqual(page.viewportSize()!.width + 1);
}

/** The Day with its margin hidden (#892): at the desk, the page at its reading width; on a phone the margin is never a column, so nothing to hide. */
async function hideMargin(page: Page) {
  await workLocally(page);
  await expect(page.getByRole("button", { name: "Previous day" })).toBeVisible();
  const hide = page.getByRole("button", { name: "Hide margin" });
  if (!(await hide.isVisible())) return;
  await hide.click();
  await expect(page.getByRole("button", { name: /^Show margin/ })).toBeVisible();
}

/**
 * Today's Day being written (#900): the caret in its text, so the editor's row
 * of buttons shows, at the page's foot on the desk and above the keyboard on a phone.
 */
async function writeToday(page: Page) {
  await workLocally(page);
  await expect(page.getByRole("button", { name: "Previous day" })).toBeVisible();
  await page.locator(".cm-content").first().click();
  await expect(page.getByRole("toolbar", { name: "Markdown actions", exact: true })).toBeVisible();
}

/**
 * Today's Day being written while its save fails (#902): the Not saved yet line
 * above the row of buttons, in the page on the desk and on the row in the
 * Phone dock, where Try now is at least 44 px to touch.
 */
async function writeTodayNotSaved(page: Page) {
  await writeToday(page);
  await breakDocumentWrites(page);
  await page.keyboard.type(" more");
  const line = page.locator("[data-not-saved]");
  await expect(line).toBeVisible();
  if ((page.viewportSize()?.width ?? 0) >= 768) return;
  const box = await line.getByRole("button", { name: "Try now", exact: true }).boundingBox();
  expect(Math.min(box!.width, box!.height), "Try now is at least 44 px each way").toBeGreaterThanOrEqual(44);
}

/**
 * The margin's Sheet on a phone (#893), at its On this day: today a year ago
 * written at the longest, over its tabs. At the desk the margin is a column
 * (its own rows), so nothing to open.
 */
async function openMarginSheet(page: Page) {
  await workLocally(page);
  await page.evaluate(
    async ({ coreUrl, long }: { coreUrl: string; long: string }) => {
      const core = await import(/* @vite-ignore */ coreUrl);
      const today: string = core.todayStr();
      const back = today.endsWith("-02-29") ? 4 : 1;
      await core.createDocument({ type: "daily", title: `${Number(today.slice(0, 4)) - back}${today.slice(4)}`, body: long });
    },
    { coreUrl: CORE_URL, long: longText("a year ago") },
  );
  const button = page.getByRole("button", { name: /^Margin/ });
  await expect(page.getByRole("button", { name: "Previous day" })).toBeVisible();
  if (!(await button.isVisible())) return;
  await button.click();
  const sheet = page.getByRole("dialog", { name: "Margin" });
  await sheet.getByRole("tab", { name: "On this day", exact: true }).click();
  await expect(sheet.getByRole("link", { name: new RegExp(longText("a year ago").slice(0, 20)) })).toBeVisible();
}

/**
 * A review's margin as a Sheet on a phone (ADR 0148), at its Reports: the
 * seed's long-titled Documents ranked. At the desk the margin is a column (the
 * Week row's), so nothing to open.
 */
async function openReviewMarginSheet(page: Page) {
  await workLocally(page);
  await expect(page.getByRole("button", { name: "Previous week" })).toBeVisible();
  const button = page.getByRole("button", { name: /^Margin/ });
  if (!(await button.isVisible())) return;
  await button.click();
  const sheet = page.getByRole("dialog", { name: "Margin" });
  await sheet.getByRole("tab", { name: "Reports", exact: true }).click();
  await expect(sheet.getByRole("tabpanel", { name: "Reports" })).toBeVisible();
}

/** Today's What happened under the date, unfolded (ADR 0144), with a long-titled Memory among the seed's lines. */
async function unfoldWhatHappened(page: Page) {
  await workLocally(page);
  await page.evaluate(
    async ({ coreUrl, long }: { coreUrl: string; long: string }) => {
      const core = await import(/* @vite-ignore */ coreUrl);
      await core.createDocument({ type: "memories_memory", title: long, folder: "Memories", fields: { date: core.todayStr(), about: [] } });
    },
    { coreUrl: CORE_URL, long: longText("memory") },
  );
  const fold = dayStrip(page).getByRole("button", { name: /^What happened · \d+$/ });
  await fold.click();
  await expect(fold).toHaveAttribute("aria-expanded", "true");
  await expect(dayStrip(page).getByRole("link", { name: new RegExp(longText("memory").slice(0, 20)) })).toBeVisible();
}

/**
 * The Journal at Days (ADR 0146) with written Days at their longest: the open
 * Day and another, quiet runs between them (one opened), a week whose review's
 * opening words are long with an unbroken word and a week with none.
 */
async function seedDays(page: Page) {
  await workLocally(page);
  await page.evaluate(
    async ({ coreUrl, long }: { coreUrl: string; long: string }) => {
      const core = await import(/* @vite-ignore */ coreUrl);
      for (const date of ["2001-02-05", "2001-02-13", "2001-02-18"]) await core.createDocument({ type: "daily", title: date, body: long });
      await core.createDocument({ type: "week", title: "2001-W07", body: long });
    },
    { coreUrl: CORE_URL, long: `${longText("opening words")} ${LONG_WORD}${LONG_WORD} ${"and many more words ".repeat(30)}` },
  );
  const days = page.getByRole("list", { name: "Days" });
  await days.getByRole("button", { name: "4 quiet days", exact: true }).click();
  await expect(days.getByRole("link", { name: /opening words/ })).toBeVisible();
  await expect(days.getByRole("link", { name: "Week 6, 2001 Write the review" })).toBeVisible();
}

/** Days with no written Day: every Day the seed made is emptied, leaving the empty state. */
async function emptyDays(page: Page) {
  await workLocally(page);
  await page.evaluate(async (coreUrl) => {
    const core = await import(/* @vite-ignore */ coreUrl);
    for (const d of await core.documentsOf("daily")) await core.patchDocument(d.id, { body: "" });
  }, CORE_URL);
  await expect(page.getByText("No Day written yet.")).toBeVisible();
}

/**
 * The Journal at Month (ADR 0146) with everything at its longest: written days
 * with photos, a week review, and the month's, quarter's and year's reviews.
 */
async function seedMonth(page: Page) {
  await workLocally(page);
  await page.evaluate(
    async ({ coreUrl, long }: { coreUrl: string; long: string }) => {
      const core = await import(/* @vite-ignore */ coreUrl);
      for (const date of ["2001-02-05", "2001-02-13", "2001-02-18"]) await core.createDocument({ type: "daily", title: date, body: `${long}\n\n![[beach.jpg]]` });
      for (const [type, title] of [["week", "2001-W07"], ["month", "2001-02"], ["quarter", "2001-Q1"], ["year", "2001"]]) await core.createDocument({ type, title, body: long });
    },
    { coreUrl: CORE_URL, long: `${LONG_WORD}${LONG_WORD} ${longText("opening words")} ${"and many more words ".repeat(30)}` },
  );
  await expect(page.getByRole("link", { name: "Week 7, 2001 review, written" })).toBeVisible();
}

/**
 * The Journal at Year (ADR 0146) at its longest: written Days in several years
 * (so several bars), long ones shaded by words, and the year's review.
 */
async function seedYear(page: Page) {
  await workLocally(page);
  await page.evaluate(
    async ({ coreUrl, long }: { coreUrl: string; long: string }) => {
      const core = await import(/* @vite-ignore */ coreUrl);
      for (const date of ["1990-06-01", "2001-02-05", "2001-02-13", "2001-07-18", "2001-12-31"]) await core.createDocument({ type: "daily", title: date, body: long });
      await core.createDocument({ type: "year", title: "2001", body: long });
    },
    { coreUrl: CORE_URL, long: `${LONG_WORD}${LONG_WORD} ${longText("opening words")} ${"and many more words ".repeat(60)}` },
  );
  await expect(page.getByRole("navigation", { name: "Years" }).getByRole("button", { name: "1990, 1 Day written" })).toBeVisible();
}

/** The Journal sidebar's calendar zoomed out `levels` times (1: a year's months, 2: the years list) — desk only, the sidebar is hidden below `lg`. */
const zoomCalendar = (levels: number) => async (page: Page) => {
  await workLocally(page);
  if ((page.viewportSize()?.width ?? 0) < 1024) return;
  const calendar = page.getByRole("complementary", { name: "Journal" }).getByRole("group", { name: "Calendar" });
  await calendar.getByRole("button", { name: "February 2001" }).click();
  if (levels > 1) await calendar.getByRole("button", { name: "2001", exact: true }).first().click();
  await expect(calendar.getByRole("button", { name: levels > 1 ? /^Earlier years$/ : /^2001-02(, written)?$/ })).toBeVisible();
};

/** The Selection menu's "Link to…": every Linkable Document, the seeded very long ones among them. */
async function openLinkSearch(page: Page) {
  await openSelectionMenu(page);
  const menu = page.getByRole("dialog", { name: "Selection menu" });
  await menu.getByRole("option", { name: "Link to…" }).click();
  await expect(menu.getByRole("option").first()).toBeVisible();
}

/** "Link to…" with another Person picked: the very long words, the very long title, and "add as alias". */
async function openLinkAlias(page: Page) {
  await openLinkSearch(page);
  const menu = page.getByRole("dialog", { name: "Selection menu" });
  await menu.getByRole("combobox", { name: "Search Documents" }).fill("Linked person");
  await menu.getByRole("option", { name: /Linked person/ }).first().click();
  await expect(menu.getByRole("checkbox")).toBeVisible();
}

/** Every Culture work type (Library, Cinema, Discotheque, Arcade). */
const CULTURE_WORKS = ["book", "comic", "manga", "movie", "series", "music", "game"];

/**
 * Culture → Now with nothing in progress and nothing hanging (ADR 0140): every
 * seeded work moved off In progress, every Exhibition back in preparation, and
 * three works of the longest title waiting, so the empty stage offers them.
 */
async function cultureNothingInProgress(page: Page) {
  await workLocally(page);
  await page.evaluate(
    async ([coreUrl, types, long]) => {
      const core = await import(/* @vite-ignore */ coreUrl);
      for (const t of types as string[]) for (const w of await core.documentsOf(t)) if (w.engagement === "IN_PROGRESS") await core.patchDocument(w.id, { engagement: "DONE" });
      for (const e of await core.documentsOf("exhibition")) await core.patchDocument(e.id, { state: "PREP" });
      for (const [i, t] of ["book", "movie", "game"].entries()) await core.putDocument({ type: t, title: long as string, body: "", creator: long, authors: [], engagement: "UNSTARTED", acquisition: "OWNED", addedOn: `2000-01-0${i + 1}`, coverUrl: "" });
    },
    [CORE_URL, CULTURE_WORKS, longText("A work waiting")] as const,
  );
  await expect(page.getByRole("heading", { level: 2, name: "Nothing in progress" })).toBeVisible();
}

/** The pages Culture's theme dresses (#849): its Module and the five Apps in it. */
const CULTURE_PAGE = /^\/(module\/culture|app\/(library|cinema|discotheque|arcade|museum))\b/;

/**
 * Culture in its own theme (#849): saved as its Settings saves it, its fonts
 * loaded, so a page is checked in them. After `workLocally`: a choice saved
 * before it leaves the signed-out notice over the page.
 */
async function cultureInItsTheme(page: Page) {
  await workLocally(page);
  await page.evaluate(async (coreUrl) => {
    const core = await import(/* @vite-ignore */ coreUrl);
    await core.saveModuleTheme("culture", "culture");
  }, CORE_URL);
  await expect(page.locator("[data-theme='culture']").first()).toBeAttached();
  await expect.poll(() => page.evaluate(() => [...document.fonts].some((f) => f.family.includes("Instrument Sans") && f.status === "loaded"))).toBe(true);
}

/** The pages the Journal's theme dresses (#885): its Module and the Journal's own pages, Memories among them. */
const JOURNAL_PAGE = /^\/(module\/journal|app\/journal)\b/;

/** The Journal in its own theme (#885), saved as its Settings saves it, its reading font loaded; after `workLocally`, as Culture's. */
async function journalInItsTheme(page: Page) {
  await workLocally(page);
  await page.evaluate(async (coreUrl) => {
    const core = await import(/* @vite-ignore */ coreUrl);
    await core.saveModuleTheme("journal", "journal");
  }, CORE_URL);
  await expect(page.locator("[data-theme='journal']").first()).toBeAttached();
  // Asked for in the poll, once its stylesheet is in: a page with no written body draws nothing in it.
  await expect.poll(() => page.evaluate(async () => (await document.fonts.load("16px 'Literata Variable'")).length)).toBeGreaterThan(0);
}

/** The pages Money's looks dress (spec #953): its Module and the three Apps in it. */
const MONEY_PAGE = /^\/(module\/money|app\/(ledger|pocket|prices))\b/;

/** Money's looks beside Lifeline's theme (`MONEY_LOOKS`), each with a face of its own to wait for. */
const MONEY_LOOK_ROWS = [
  { id: "money-pro", name: "Pro", face: "IBM Plex Mono" },
  { id: "money-play", name: "Play", face: "Bricolage Grotesque Variable" },
] as const;

/** Money in one of its looks, saved as its Settings saves it, its amounts' face loaded; after `workLocally`, as Culture's. */
async function moneyInItsLook(page: Page, id: string) {
  await workLocally(page);
  await page.evaluate(
    async ([coreUrl, look]) => {
      const core = await import(/* @vite-ignore */ coreUrl!);
      await core.saveModuleTheme("money", look);
    },
    [CORE_URL, id],
  );
  await expect(page.locator(`[data-theme='${id}']`).first()).toBeAttached();
  const face = MONEY_LOOK_ROWS.find((l) => l.id === id)!.face;
  await expect.poll(() => page.evaluate(async (name) => (await document.fonts.load(`16px '${name}'`)).length, face)).toBeGreaterThan(0);
}

/** The desk's two sizes a look is checked at: Money's Window, and a full screen. A phone keeps its own. */
const DESK_SIZES = [
  { width: 1000, height: 680 },
  { width: 1440, height: 900 },
] as const;

/**
 * Lifeline in light (#850): chosen as Settings' Theme chooses it, and worn by
 * the page before it is checked. After `workLocally`, as Culture's theme.
 */
async function lifelineInLight(page: Page) {
  await workLocally(page);
  await page.evaluate(async (coreUrl) => {
    const core = await import(/* @vite-ignore */ coreUrl);
    await core.saveScheme("light");
  }, CORE_URL);
  await expect(page.locator("html")).toHaveClass(/\blight\b/);
}

/** Settings with its Theme section (#850) on the page: the three choices, at their place after Account and sync. */
async function settingsWithTheme(page: Page) {
  await workLocally(page);
  await expect(page.getByRole("group", { name: "Theme" })).toBeVisible();
  await expect(page.getByRole("radio", { name: "Match my device" })).toBeVisible();
}

/** The works Culture → Now is checked with at their longest, by medium: the strip's word for each, after its title. */
const CULTURE_LONGEST = { manga: "reading", series: "watching", film: "watching", album: "listening", game: "playing" } as const;

/**
 * Culture → Now at its longest (ADR 0140): one work of every medium in
 * progress, each of the longest title (and maker), in its Player. A manga with
 * no cover and a 1,150-chapter run leads the strip; a series past 1,000
 * Episodes with no Seasons, a film, an album past 1,000 Tracks whose next
 * Track has the longest name, a game, and today's artwork follow. `then`
 * picks the one on the stage (the manga, folded too, by default).
 */
function cultureLongest(then: "open" | "folded" | "artwork" | Exclude<keyof typeof CULTURE_LONGEST, "manga">) {
  return async (page: Page) => {
    await workLocally(page);
    const titleOf = (medium: string) => longText(`A ${medium} in progress`);
    const artTitle = longText("A work in progress");
    // The work on the stage: the manga leads until another is picked.
    const title = then === "artwork" ? artTitle : titleOf(then === "open" || then === "folded" ? "manga" : then);
    await page.evaluate(
      async ([coreUrl, manga, series, film, album, game, art, track]) => {
        const core = await import(/* @vite-ignore */ coreUrl);
        const doing = { body: "", engagement: "IN_PROGRESS", addedOn: "2026-01-01", coverUrl: "" };
        await core.putDocument({ ...doing, type: "manga", title: manga, authors: [], acquisition: "OWNED", startedOn: "2099-01-06", partsTracked: true, size: 1150, caughtUpPart: 1028 });
        await core.putDocument({ ...doing, type: "series", title: series, creator: series, startedOn: "2099-01-05", partsTracked: true, size: 1100, caughtUpPart: 1028 });
        await core.putDocument({ ...doing, type: "movie", title: film, creator: film, startedOn: "2099-01-04" });
        const record = await core.putDocument({ ...doing, type: "music", title: album, creator: album, startedOn: "2099-01-03", partsTracked: true, size: 1100, caughtUpPart: 1028 });
        await core.putDocument({ type: "discotheque_part", title: "", body: "", work: record.id, group: 0, number: 1029, name: track, readOn: "", liked: false, rating: 0 });
        await core.putDocument({ ...doing, type: "game", title: game, creator: game, startedOn: "2099-01-01" });
        const painting = await core.putDocument({ type: "painting", title: art, body: "", artistId: "", year: art, imageUrl: "" });
        for (const e of await core.documentsOf("exhibition")) await core.patchDocument(e.id, { state: "PREP" });
        const show = await core.putDocument({ type: "exhibition", title: art, body: "", state: "HANGING", hungOn: "2026-01-01", archivedOn: "" });
        await core.putDocument({ type: "room", title: art, body: "", exhibitionId: show.id, order: 1, artworkIds: [painting.id] });
      },
      [CORE_URL, titleOf("manga"), titleOf("series"), titleOf("film"), titleOf("album"), titleOf("game"), artTitle, longText("A track")] as const,
    );
    const stage = page.getByRole("region", { name: "In progress" });
    await expect(stage.getByRole("heading", { level: 2, name: titleOf("manga"), exact: true })).toBeVisible();
    await expect(stage).toContainText("1,028 of 1,150 chapters");
    if (then === "folded") {
      await stage.getByRole("button", { name: "Fold the player away" }).click();
      await expect(stage.getByRole("button", { name: "Open the player" })).toBeVisible();
    } else if (then === "artwork") {
      await stage.getByRole("button", { name: `${title}, on display today`, exact: true }).click();
      await expect(stage.getByText("On display today", { exact: true })).toBeVisible();
    } else if (then !== "open") {
      await stage.getByRole("button", { name: `${title}, ${CULTURE_LONGEST[then]}`, exact: true }).click();
      await expect(stage.getByRole("heading", { level: 2, name: title, exact: true })).toBeVisible();
      if (then === "series") await expect(stage.getByRole("button", { name: "Episode 1029, not watched" })).toBeVisible();
      if (then === "album") await expect(stage.getByRole("button", { name: "Track 1029, not heard" })).toBeVisible();
    }
  };
}

/** Knowledge → Today with every Topic archived: the "Keep what you learn" empty state (#756). */
async function todayWithoutTopics(page: Page) {
  await workLocally(page);
  await page.evaluate(async (coreUrl) => {
    const core = await import(/* @vite-ignore */ coreUrl);
    for (const t of await core.documentsOf("language")) await core.patchDocument(t.id, { archived: true });
  }, CORE_URL);
  await expect(page.getByText("Keep what you learn, a Topic at a time.")).toBeVisible();
}

/**
 * Knowledge → Today with nothing due anywhere (#756): the seed's Topics
 * archived, and one of the longest name holding a Word practised just now
 * and a new one its cap of 0 keeps waiting — "All done for today" on the
 * strip and the tile.
 */
async function todayAllDone(page: Page) {
  await workLocally(page);
  await page.evaluate(
    async ([coreUrl, long, word]) => {
      const core = await import(/* @vite-ignore */ coreUrl);
      for (const t of await core.documentsOf("language")) await core.patchDocument(t.id, { archived: true });
      const topic = await core.putDocument({ type: "language", title: long, name: long, newCap: 0, archived: false, tallies: [], tags: [] });
      const at = new Date(Date.now() - 60_000).toISOString();
      const w = await core.putDocument({ type: "language_word", languageId: topic.id, term: word, meaning: long, notes: "", origin: "", originId: "", paused: false, addedAt: at, tags: [] });
      await core.putDocument({ type: "language_word", languageId: topic.id, term: "nuevo", meaning: long, notes: "", origin: "", originId: "", paused: false, addedAt: at, tags: [] });
      for (const slot of ["forward", "reverse"]) await core.putDocument({ type: "language_recall", title: "", languageId: topic.id, itemId: w.id, slot, grade: "pass", at, tags: [] });
    },
    [CORE_URL, longText("Done topic"), LONG_WORD] as const,
  );
  await expect(page.getByText("All done for today")).toHaveCount(2);
}

/**
 * Knowledge → Today at its longest (#756): eight Topics of the longest names,
 * one an unbroken word, each with a Word a Wordle-like can draw (so the
 * Puzzles column lists them all), and one holding over a thousand new and a
 * hundred and fifty due Prompts.
 */
async function todayAtItsLongest(page: Page) {
  await workLocally(page);
  await page.evaluate(
    async ([coreUrl, long, word]) => {
      const core = await import(/* @vite-ignore */ coreUrl);
      const back = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();
      const ids: string[] = [];
      for (let i = 0; i < 8; i++) {
        const name = i === 7 ? word : `${long} ${i}`;
        const topic = await core.putDocument({ type: "language", title: name, name, newCap: 5000, archived: false, tallies: [], tags: [] });
        const w = await core.putDocument({ type: "language_word", languageId: topic.id, term: "palabra", meaning: long, notes: "", origin: "", originId: "", paused: false, addedAt: back(3), tags: [] });
        await core.putDocument({ type: "language_recall", title: "", languageId: topic.id, itemId: w.id, slot: "reverse", grade: "pass", at: back(3), tags: [] });
        ids.push(topic.id);
      }
      // In two writes, so the page re-reads them twice rather than a thousand times.
      const big = ids[0];
      const wordOf = (term: string) => ({ type: "language_word", languageId: big, term, meaning: long, notes: "", origin: "", originId: "", paused: false, addedAt: back(40), tags: [] });
      const words = await core.putDocuments([...Array.from({ length: 600 }, (_, n) => wordOf(`${word}${n}`)), ...Array.from({ length: 75 }, (_, n) => wordOf(`due${n}`))]);
      const due = words.slice(600) as { id: string }[];
      await core.putDocuments(due.flatMap((w) => ["forward", "reverse"].map((slot) => ({ type: "language_recall", title: "", languageId: big, itemId: w.id, slot, grade: "pass", at: back(30), tags: [] }))));
    },
    [CORE_URL, longText("Board topic"), LONG_WORD] as const,
  );
  await expect(page.getByText(/^\d{3} due · \d{4} new$/)).toBeVisible({ timeout: 60_000 });
}

/**
 * Money's Spend with ended Allowances to renew (spec #949, ADR 0065): the longest
 * name and amount, with an Allowance running or none. Names wrap; amounts stay on
 * one line.
 */
function spendEnded(running: boolean) {
  return async (page: Page) => {
    await workLocally(page);
    await inCore(
      page,
      async (core, { name, running }) => {
        for (const a of await core.documentsOf("pocket_allowance")) await core.removeDocument(a.id);
        const from = `${core.todayStr().slice(0, 7)}-01`;
        const before = `${core.addDays(from, -1).slice(0, 7)}-01`;
        const add = (name: string, start: string, amount: number) => core.putDocument({ type: "pocket_allowance", title: "", name, period: "month", from: start, to: "", amount, emoji: "", color: "" });
        await add(name, before, 99_999_999_999);
        await add("Fun", before, 5_000);
        if (running) await add("Running", from, 30_000);
      },
      { name: longText("Ended allowance"), running },
    );
    const card = page.locator("main [data-spend-renew]");
    // The Card moves under the running ones once they show: measure it only then.
    await expect(page.locator("main [data-spend-allowance]")).toHaveCount(running ? 1 : 0);
    await expect(card.locator("[data-renew]")).toHaveCount(2);
    for (const amount of await card.locator("[data-renew-amount]").all()) {
      const box = (await amount.boundingBox())!;
      const line = await amount.evaluate((el) => parseFloat(getComputedStyle(el).lineHeight));
      expect(box.height, `"${await amount.textContent()}" stays on one line`).toBeLessThan(line * 1.5);
    }
  };
}

/** A work's correctable days (ADR 0142), each a September day: the widest a month is written. */
const HISTORY_DAYS = { acquiredOn: "2026-09-30", finishedOn: "2026-09-30" };

/** Log a Completion for every Habit and a slip for every Negative, long notes, then tap a row's date and time: the dialog that corrects it (ADR 0142). */
async function openRowMoment(page: Page) {
  await workLocally(page);
  await page.evaluate(
    async ([coreUrl, note]) => {
      const core = await import(/* @vite-ignore */ coreUrl);
      const occurredAt = new Date().toISOString();
      const habits = await core.documentsOf("habit");
      for (const h of habits) await core.putDocument({ type: "habit_completion", title: "Done", habitId: h.id, occurredAt, note });
      for (const n of await core.documentsOf("negative"))
        await core.putDocument({ type: "negative_completion", title: "Logged", negativeId: n.id, affectedHabitId: habits[0].id, occurredAt, note });
    },
    [CORE_URL, longText("A note on the log")] as const,
  );
  await page.getByRole("button", { name: /^Change when, / }).first().click();
  await expect(page.getByRole("dialog", { name: "Change when" })).toBeVisible();
}

const SCREENS: ScreenCase[] = [
  // Core destinations.
  { name: "Calendar · Upcoming", path: "/calendar?view=upcoming", afterOpen: upcomingWithWork },
  { name: "Calendar · Day", path: "/calendar?view=day" },
  { name: "Calendar · Day · Event dialog at an hour", path: `/calendar?view=day&d=${QUICK_ADD_DAY}`, afterOpen: quickAddOpen },
  { name: "Calendar · 3 Day", path: "/calendar?view=3day" },
  { name: "Calendar · Week", path: "/calendar?view=week" },
  { name: "Calendar · Week · Peek of an Event", path: `/calendar?view=week&d=${PEEK_DAY}`, afterOpen: eventPeekFromSchedule },
  { name: "Calendar · Week · Peek of a Task from its block", path: `/calendar?view=week&d=${PEEK_DAY}`, afterOpen: taskPeekFromBlock },
  { name: "Calendar · Week · Peek of a Time blocker from its band", path: `/calendar?view=week&d=${PEEK_DAY}`, afterOpen: blockerPeekFromBand },
  { name: "Calendar · Week · Filter", path: "/calendar?view=week", afterOpen: calendarFilterOpen },
  { name: "Calendar · Week · a subscription's read-only card", path: `/calendar?view=week&d=${PEEK_DAY}`, afterOpen: icalCardFromSchedule },
  { name: "Calendar · Month", path: "/calendar?view=month" },
  { name: "Calendar · Month · Peek of a Task from its chip", path: `/calendar?view=month&d=${PEEK_DAY}`, afterOpen: taskPeekFromMonthChip },
  { name: "Calendar · Settings", path: "/calendar/settings" },
  { name: "Hub · empty stage", path: "/calendar", afterOpen: closeAllWindows },
  { name: "Hub · a Module in a 400px Window", path: "/calendar", afterOpen: inNarrowWindow },
  // The phone's Hub grid (#664): every Module and Surface as a tile, Find at the foot. On the desk, `/hub` is the desk.
  { name: "Hub · phone grid", path: "/hub", afterOpen: workLocally },
  { name: "Map", path: "/map", afterOpen: longWorld },
  { name: "Graph", path: "/graph" },
  { name: "Bases", path: "/base", afterOpen: workLocally },
  { name: "Base", path: "/base/task" },
  { name: "Screens", path: "/screens" },
  { name: "Screen with every Card", path: "/screen/e2elongcontent1", afterOpen: workLocally },
  { name: "Settings", path: "/settings", afterOpen: settingsWithTheme },
  { name: "Settings · Macros", path: "/settings/macros", afterOpen: macrosWithLongContent() },
  { name: "Settings · Macros · editor", path: "/settings/macros", afterOpen: macrosWithLongContent(true) },
  { name: "Settings · Keys", path: "/settings/keys", afterOpen: seedKeyBindings },
  { name: "Settings · Keys · bind a key", path: "/settings/keys", afterOpen: bindTakenKey },
  { name: "Guide", path: "/guide" },
  { name: "Guide · Claude connector", path: "/guide/connector" },
  { name: "Handoff · sign in", path: `/handoff#${LONG_HANDOFF}` },
  { name: "Handoff · Quote", path: `/handoff#${LONG_HANDOFF}`, afterOpen: workLocally },
  { name: "Handoff · picker", path: `/handoff#${encodeHandoff({ title: longText("A page"), text: "", url: `https://example.com/${LONG_WORD}` })}`, afterOpen: pickerWithWorkspaces },
  { name: "Handoff · unreadable", path: "/handoff#v1.not-a-handoff", afterOpen: workLocally },
  { name: "Handoff · Saved", path: "/handoff/done", afterOpen: workLocally },
  { name: "Selection menu", path: "/app/journal", afterOpen: openSelectionMenu },
  { name: "Selection menu · Link to…", path: "/app/journal", afterOpen: openLinkSearch },
  { name: "Selection menu · add as alias", path: "/app/journal", afterOpen: openLinkAlias },
  { name: "Link offer", path: "/app/journal", afterOpen: openLinkOffer },
  { name: "Link offer, in light", path: "/app/journal", afterOpen: openLinkOffer, light: true },
  { name: "Handoff · shared", path: LONG_SHARE, afterOpen: workLocally },
  { name: "Handoff · shared, Saved", path: LONG_SHARE, afterOpen: sharedAndSaved },

  // Modules.
  { name: "House", path: "/module/house", afterOpen: workLocally },
  { name: "House · Calendar", path: "/module/house/calendar" },
  { name: "House · Calendar · Upcoming", path: "/module/house/calendar?view=upcoming" },
  { name: "Projects", path: "/module/tasks" },
  { name: "Culture", path: "/module/culture", afterOpen: workLocally },
  { name: "Culture · nothing in progress", path: "/module/culture", afterOpen: cultureNothingInProgress },
  { name: "Culture · the longest works", path: "/module/culture", afterOpen: cultureLongest("open") },
  { name: "Culture · the longest works, folded", path: "/module/culture", afterOpen: cultureLongest("folded") },
  { name: "Culture · today's artwork at its longest", path: "/module/culture", afterOpen: cultureLongest("artwork") },
  { name: "Culture · the longest series", path: "/module/culture", afterOpen: cultureLongest("series") },
  { name: "Culture · the longest film", path: "/module/culture", afterOpen: cultureLongest("film") },
  { name: "Culture · the longest album", path: "/module/culture", afterOpen: cultureLongest("album") },
  { name: "Culture · the longest game", path: "/module/culture", afterOpen: cultureLongest("game") },
  { name: "Culture · Settings", path: "/module/culture/settings", afterOpen: workLocally },
  { name: "Money", path: "/module/money", afterOpen: workLocally },
  { name: "Money · Spend at its longest", path: "/module/money", afterOpen: spendLongest },
  { name: "Money · Spend keyed in", path: "/module/money", afterOpen: spendKeyed },
  { name: "Money · Spend in a 320px Window", path: "/calendar", afterOpen: spendInNarrowWindow },
  { name: "Money · Pocket in a 320px Window", path: "/calendar", afterOpen: pocketInNarrowWindow },
  { name: "Money · Spend with ended allowances", path: "/module/money", afterOpen: spendEnded(true) },
  { name: "Money · Spend with ended allowances, none running", path: "/module/money", afterOpen: spendEnded(false) },
  { name: "Money · Overview", path: "/module/money/overview", afterOpen: workLocally },
  { name: "Money · Settings", path: "/module/money/settings", afterOpen: workLocally },
  { name: "Money · Look up", path: "/module/money/look-up", afterOpen: lookUpLongest },
  { name: "Money · Import statement, which Account", path: "/module/money/look-up", afterOpen: importWhichAccount },
  { name: "Progress", path: "/module/progress", afterOpen: workLocally },
  { name: "Knowledge · Today", path: "/module/languages", afterOpen: workLocally },
  { name: "Knowledge · Today · no Topics", path: "/module/languages", afterOpen: todayWithoutTopics },
  { name: "Knowledge · Today · all done", path: "/module/languages", afterOpen: todayAllDone },
  { name: "Knowledge · Today · at its longest", path: "/module/languages", afterOpen: todayAtItsLongest },
  { name: "Knowledge · Practice in focus mode", path: "/module/languages", afterOpen: practiceInFocus },
  { name: "Knowledge · Practice end summary", path: "/module/languages", afterOpen: practiceEnded },
  { name: "Journal module", path: "/module/journal" },
  { name: "Journal · Overview", path: "/module/journal/overview", afterOpen: workLocally },
  { name: "Journal · Settings", path: "/module/journal/settings", afterOpen: workLocally },
  // World has no map (ADR 0135): its home lands on the People screen.
  { name: "World module", path: "/module/people" },
  { name: "Notes module", path: "/module/notes" },
  { name: "Thoughts module", path: "/module/thoughts" },
  { name: "Research module", path: "/module/research" },
  { name: "Manuscript module", path: "/module/manuscript" },

  // The Vault (Note-taking's layout).
  { name: "Vault", path: "/vault", afterOpen: workLocally },
  // A Peek edits (ADR 0085): a user-defined type's whole Peek, and a built-in's with the user's own Field beneath the App's part.
  { name: "Vault · Peek of a user-defined type", path: "/vault", afterOpen: peekOf("e2eperson") },
  { name: "Vault · Peek with the user's own Field", path: "/vault", afterOpen: peekOf("book", true) },
  // …and writes its body with the Vault's editor, the panel widened (ADR 0085).
  { name: "Vault · Peek writing its body", path: "/vault", afterOpen: peekOf("note", false, true) },
  { name: "Vault · Peek of a user-defined type, writing", path: "/vault", afterOpen: peekOf("e2eperson", false, true) },
  // The Apps' own editable Peeks (#182): Ledger, Pocket, Prices, Knowledge, Projects.
  ...["ledger_transaction", "ledger_account", "ledger_category", "pocket_allowance", "price_product", "price_receipt", "price_shop", "language_word", "language_sentence", "knowledge_fact", "project"].map(
    (type): ScreenCase => ({ name: `Vault · Peek of ${type}`, path: "/vault", afterOpen: peekOf(type) }),
  ),
  // The Apps' own editable parts (ADR 0085): a Task's and an Event's Fields edited through their App's controls.
  { name: "Vault · Peek of a Task", path: "/vault", afterOpen: peekOf("task") },
  { name: "Vault · Peek of a Task, For a Person", path: "/vault", afterOpen: peekWithPerson("task", "for") },
  { name: "Vault · Peek of a done Task, its Done day", path: "/vault", afterOpen: donePeekOfTask(false) },
  { name: "Vault · Peek of a recurring Task, its Completed repeats", path: "/vault", afterOpen: donePeekOfTask(true) },
  { name: "Vault · Peek of an Event", path: "/vault", afterOpen: peekOf("event") },
  { name: "Vault · Peek of an Event, With a Person", path: "/vault", afterOpen: peekWithPerson("event", "with") },
  { name: "Vault · Peek of an attached blocker", path: "/vault", afterOpen: attachedBlockerPeek },
  { name: "Vault · Peek of a Project, writing beneath its App's part", path: "/vault", afterOpen: peekOf("project", false, true) },
  // House's editable Peeks (ADR 0085): each App's own controls over a long-titled Document.
  { name: "Vault · Peek of chore", path: "/vault/d/:id", type: "chore", afterOpen: peekOf("chore") },
  { name: "Vault · Peek of chore, with the days it was done", path: "/vault/d/:id", type: "chore", afterOpen: choreWithTicks },
  { name: "Vault · Peek of provision", path: "/vault/d/:id", type: "provision", afterOpen: peekOf("provision") },
  { name: "Vault · Peek of provision · date picker open", path: "/vault/d/:id", type: "provision", afterOpen: datePickerOpen },
  { name: "Vault · Peek of need", path: "/vault/d/:id", type: "need", afterOpen: peekOf("need") },
  // The Progress Apps' editable Peeks (ADR 0085), each drawn by its App.
  { name: "Vault · Peek of a Stat", path: "/vault", afterOpen: peekOf("stat") },
  { name: "Vault · Peek of a Stat · seven-digit Daily quota", path: "/vault", afterOpen: sevenDigitQuota(true) },
  { name: "Vault · Peek of a Workout session", path: "/vault", afterOpen: peekOf("workout_session") },
  { name: "Vault · Peek of a Habit", path: "/vault", afterOpen: peekOf("habit") },
  { name: "Vault · Peek of a Negative activity", path: "/vault", afterOpen: peekOf("negative") },
  { name: "Vault · Peek of a Mood", path: "/vault", afterOpen: peekOf("mood") },
  { name: "Vault · Peek of a Fine", path: "/vault", afterOpen: peekOf("swearjar_fine") },
  // The Culture Apps' editable Peeks (ADR 0085), each drawn by its own App.
  { name: "Vault · Peek of a book", path: "/vault", afterOpen: peekOf("book") },
  { name: "Vault · Peek of an Author", path: "/vault", afterOpen: peekOf("author") },
  { name: "Vault · Peek of a film", path: "/vault", afterOpen: peekOf("movie") },
  { name: "Vault · Peek of a Cinema playlist", path: "/vault", afterOpen: peekOf("cinema_playlist") },
  { name: "Vault · Peek of an album", path: "/vault", afterOpen: peekOf("music") },
  { name: "Vault · Peek of a Discotheque playlist", path: "/vault", afterOpen: peekOf("discotheque_playlist") },
  { name: "Vault · Peek of a game", path: "/vault", afterOpen: peekOf("game") },
  { name: "Vault · Peek of a painting", path: "/vault", afterOpen: peekOf("painting") },
  { name: "Vault · Peek of a building", path: "/vault", afterOpen: peekOf("architecture") },
  // The writing Apps' own editable parts (ADR 0085).
  { name: "Vault · Peek of a Day", path: "/vault", afterOpen: peekOf("daily") },
  { name: "Vault · Peek of a Week", path: "/vault", afterOpen: peekOf("week") },
  { name: "Vault · Peek of a Source", path: "/vault", afterOpen: peekOf("source") },
  { name: "Vault · Peek of a Note", path: "/vault", afterOpen: peekOf("note") },
  { name: "Vault · Peek of a Quote", path: "/vault", afterOpen: peekOf("quote") },
  { name: "Vault · Peek of an Essay", path: "/vault", afterOpen: peekOf("essay") },
  { name: "Vault · Peek of a Manuscript", path: "/vault", afterOpen: peekOf("manuscript") },
  { name: "Vault · Peek of a Chapter", path: "/vault", afterOpen: peekOf("chapter") },
  { name: "Vault · Peek of a Thought", path: "/vault", afterOpen: peekOf("thought") },
  {
    // The file tree's "New thought" focused: a tooltip names it on the desk; a touch phone shows none (ADR 0079).
    name: "Vault · Tooltip",
    path: "/vault",
    afterOpen: async (page) => {
      await workLocally(page);
      const button = page.getByRole("button", { name: "New thought", exact: true });
      const touch = await page.evaluate(() => !matchMedia("(hover: hover) and (pointer: fine)").matches);
      if (!touch) {
        await button.focus();
        await expect(page.getByRole("tooltip")).toHaveText("New thought");
        return;
      }
      if (await button.isVisible()) await button.focus();
      await page.waitForTimeout(600);
      await expect(page.locator("[data-slot=tooltip-content]")).toHaveCount(0);
    },
  },
  { name: "Journal · Today", path: "/app/journal" },
  // A Day whose Memories panel holds a long-titled Memory dated that day (ADR 0137).
  { name: "Journal · Day with a Memory", path: "/app/journal", afterOpen: seedDayMemory },
  { name: "Journal · Day, What happened unfolded", path: "/app/journal", afterOpen: unfoldWhatHappened },
  { name: "Journal · Day, margin hidden", path: "/app/journal", afterOpen: hideMargin },
  { name: "Journal · Today, writing with the row of buttons", path: "/app/journal", afterOpen: writeToday },
  { name: "Journal · Today, a page not saved", path: "/app/journal", afterOpen: writeTodayNotSaved },
  { name: "Journal · Day, the margin's Sheet", path: "/app/journal", afterOpen: openMarginSheet },
  // Reviews (ADR 0148): the current four and the shelf, with long reviews, and with none (the seed's Days are today's).
  { name: "Journal · Reviews", path: "/app/journal/p", afterOpen: seedReviews },
  { name: "Journal · Reviews (none)", path: "/app/journal/p" },
  { name: "Journal · Week", path: "/app/journal/p/:key", params: { key: "2026-W42" } },
  { name: "Journal · Year", path: "/app/journal/p/2026" },
  { name: "Journal · Week, the margin's Sheet", path: "/app/journal/p/:key", params: { key: "2026-W42" }, afterOpen: openReviewMarginSheet },
  { name: "Journal · Review that can't exist", path: "/app/journal/p/:key", params: { key: "2026-W60" } },
  // A date with no Day and a period with no review keep the sidebar (#206).
  { name: "Journal · Day not written", path: "/app/journal?d=2001-02-14" },
  { name: "Journal · Day not written, between written Days", path: "/app/journal?d=2001-02-14", afterOpen: seedWrittenNeighbours },
  { name: "Journal · Month without a review", path: "/app/journal/p/:key", params: { key: "2001-02" } },
  { name: "Journal · Calendar months of a year", path: "/app/journal?d=2001-02-14", afterOpen: zoomCalendar(1) },
  { name: "Journal · Calendar years", path: "/app/journal?d=2001-02-14", afterOpen: zoomCalendar(2) },
  // Days (ADR 0146): written Days with quiet runs and week lines, and the empty state.
  { name: "Journal · Days", path: "/app/journal?d=2001-02-18&z=days", afterOpen: seedDays },
  { name: "Journal · Days (none written)", path: "/app/journal?d=2001-02-18&z=days", afterOpen: emptyDays },
  { name: "Journal · Month", path: "/app/journal?d=2001-02-18&z=month", afterOpen: seedMonth },
  { name: "Journal · Month (none written)", path: "/app/journal?d=2001-02-18&z=month", afterOpen: emptyDays },
  { name: "Journal · at Year", path: "/app/journal?d=2001-02-18&z=year", afterOpen: seedYear },
  { name: "Journal · at Year (none written)", path: "/app/journal?d=2001-02-18&z=year", afterOpen: emptyDays },
  { name: "Journal · Types", path: "/app/journal/t" },
  { name: "Journal · Types (old link)", path: "/app/journal/c" },
  // The Memories grid (ADR 0136): a tile with the longest title, and the empty state.
  { name: "Journal · Memories", path: "/app/journal/memories", type: "memories_memory" },
  { name: "Journal · Memories (none)", path: "/app/journal/memories" },
  // Remember from the Memories place (#933): its dialog over a long-titled Memory from the past.
  { name: "Journal · Memories, Remember", path: "/app/journal/memories", afterOpen: openRemember },
  // A Memory's page (ADR 0136): the longest title, and an About of three long-titled Documents.
  { name: "Journal · Memory", path: "/app/journal/memories/:id", type: "memories_memory" },
  // A Memory with no photo, its title one unbroken word, shown as its tile's picture (#884).
  { name: "Journal · Memories, no photo", path: "/app/journal/memories", afterOpen: seedPhotolessMemory },
  // The longest title shared by three Memories: the middle one's page says which it is, beside its margin and a foot with a Memory either side (#884).
  { name: "Journal · Memory, longest title shared", path: "/app/journal/memories", afterOpen: openSharedTitleMemory },
  {
    // The Type editor over the seeded type with long Field, option and type labels, every fold-out open.
    name: "Journal · Types · Type editor",
    path: "/app/journal/t",
    afterOpen: async (page) => {
      await openPeopleTypeEditor(page);
      const gears = page.getByRole("dialog").getByRole("button", { name: "Field settings" });
      await expect(gears.first()).toBeVisible();
      for (const g of await gears.all()) await g.click();
    },
  },
  {
    // The Type editor's "+ Field" menu open: a dropdown on the desk, a bottom sheet on a phone.
    name: "Journal · Types · + Field menu",
    path: "/app/journal/t",
    afterOpen: async (page) => {
      await openPeopleTypeEditor(page);
      await page.getByRole("dialog").getByRole("button", { name: "Field", exact: true }).click();
      await expect(page.getByText("adds a board layout to its Base")).toBeVisible();
    },
  },
  {
    // The AlertDialog (ADR 0079) before the seeded empty type with a long label is deleted: Cancel has the focus.
    name: "Journal · Types · Delete type confirmation",
    path: "/app/journal/t",
    afterOpen: async (page) => {
      await workLocally(page);
      await page.getByRole("button", { name: /^Edit the type Places/ }).first().click();
      await page.getByRole("dialog").getByRole("button", { name: "Delete type" }).click();
      const confirm = page.getByRole("alertdialog");
      await expect(confirm.getByRole("button", { name: "Delete type" })).toBeVisible();
      await expect(confirm.getByRole("button", { name: "Cancel" })).toBeFocused();
    },
  },
  { name: "Journal · One type", path: "/app/journal/t/:type", params: { type: "e2eperson" } },
  { name: "Journal · One type · two dates, To open", path: `/app/journal/t/:type?w=custom&from=${dayFromToday(-10)}`, params: { type: "e2eperson" }, afterOpen: reportToOpen },
  { name: "Journal · One type (old link)", path: "/app/journal/c/:type", params: { type: "e2eperson" } },
  { name: "Journal · Types · Templates", path: "/app/journal/t?tab=templates" },
  { name: "Journal · Templates (old link)", path: "/app/journal/templates" },
  { name: "Journal · Page", path: "/app/journal/d/:id", type: "template" },
  {
    // The palette's Pages (#899): the longest titles and unbroken words, found by their words, wrap or end with an ellipsis.
    name: "Palette · Pages found by their words",
    path: "/app/journal",
    afterOpen: async (page) => {
      await workLocally(page);
      await inCore(
        page,
        async (core, a: { title: string; word: string }) => {
          await core.createDocument({ type: "note", title: a.title, body: `Palette words ${a.word} ${a.title}` });
          await core.createDocument({ type: "note", title: a.word, body: `${a.word}${a.word} palette words` });
        },
        { title: longText("A page"), word: LONG_WORD },
      );
      await openPalette(page);
      await page.getByRole("dialog").getByRole("combobox").fill("palette words");
      await expect(page.getByRole("dialog").getByText("Pages", { exact: true })).toBeVisible();
      await expect(page.getByRole("dialog").getByRole("option", { name: new RegExp(LONG_WORD) }).first()).toBeVisible();
    },
  },
  { name: "Vault · Thought", path: "/vault/d/:id", type: "thought" },

  // App screens.
  { name: "Chores", path: "/app/chores" },
  { name: "Pantry", path: "/app/pantry" },
  { name: "Shopping list", path: "/app/shopping" },
  { name: "Tasks", path: "/app/tasks", afterOpen: workLocally },
  {
    // The Archived tab: an EmptyState (nothing is archived in the seed). A select on a phone.
    name: "Tasks · Archived",
    path: "/app/tasks",
    afterOpen: async (page) => {
      await workLocally(page);
      if ((page.viewportSize()?.width ?? 0) >= 768) await page.getByRole("tab", { name: /^Archived/ }).click();
      else {
        await page.getByRole("combobox", { name: "View" }).click();
        await page.getByRole("option", { name: /^Archived/ }).click();
      }
      await expect(page.getByText("Archive is empty.")).toBeVisible();
    },
  },
  {
    // The Move dialog: the calendar in place under a very long title.
    name: "Tasks · Move dialog",
    path: "/app/tasks",
    afterOpen: async (page) => {
      await workLocally(page);
      await page.getByRole("button", { name: "More" }).first().click();
      await page.getByRole("menuitem", { name: "Move to day…" }).click();
      await expect(page.getByRole("dialog").locator('[data-slot="calendar"]')).toBeVisible();
    },
  },
  { name: "Projects · Timeline", path: "/app/projects/timeline" },
  { name: "Project", path: "/app/projects/p/:id", type: "project" },
  // A finished Project's Started and Ended days (ADR 0142), one of them "No date".
  { name: "Project · finished, its days", path: "/app/projects/p/:id", type: "project", afterOpen: finishedProject() },
  { name: "Project · finished, its days in the Peek", path: "/app/projects/p/:id", type: "project", afterOpen: finishedProject(true) },
  { name: "Project · reached Milestone's dialog", path: "/app/projects/p/:id", type: "project", afterOpen: reachedMilestoneDialog },
  { name: "Events", path: "/calendar/events", afterOpen: workLocally },
  { name: "Events · Time blocker · time list open", path: "/calendar/events?tab=blockers", afterOpen: timeListOpen },
  {
    // The Event dialog saved without a title: the Field's error under the title, not a toast.
    name: "Events · Event dialog error",
    path: "/calendar/events",
    afterOpen: async (page) => {
      await workLocally(page);
      await page.getByRole("button", { name: "New event" }).click();
      const dialog = page.getByRole("dialog");
      await dialog.getByRole("button", { name: "Add event" }).click();
      const title = dialog.getByRole("textbox", { name: "Title" });
      await expect(title).toHaveAttribute("aria-invalid", "true");
      await expect(title).toHaveAccessibleDescription("Title required");
      await expect(title).toBeFocused();
      await expect(page.getByText("Title required"), "under the field only, no toast").toHaveCount(1);
    },
  },
  {
    // The Event dialog with the seeded long-named Event templates listed above the Form, one picked: the long title and notes in the Fields; "Or place here" below.
    name: "Events · Event dialog · templates",
    path: "/calendar/events",
    afterOpen: async (page) => {
      await workLocally(page);
      await page.getByRole("button", { name: "New event" }).click();
      const dialog = page.getByRole("dialog", { name: "New event" });
      const templates = dialog.getByRole("group", { name: "Event templates" });
      await expect(templates).toBeVisible();
      await templates.getByRole("button").first().click();
      await expect(dialog.getByRole("textbox", { name: "Title" })).not.toHaveValue("");
      await expect(dialog.getByRole("group", { name: "Or place here" })).toBeVisible();
    },
  },
  {
    // The Event template dialog: the kit Length picker, holding a custom length of days.
    name: "Events · Event template dialog",
    path: "/calendar/events?tab=templates",
    afterOpen: async (page) => {
      await workLocally(page);
      await page.getByRole("button", { name: "New event template" }).click();
      const length = page.getByRole("dialog").getByRole("group", { name: "Length" });
      await length.getByRole("textbox").fill("12d 23h 45m");
      await length.getByRole("textbox").press("Enter");
      await expect(length.getByRole("textbox")).toHaveValue("12d 23h 45m");
      await expect(length.getByRole("button", { name: "1h", exact: true })).toHaveAttribute("aria-pressed", "false");
    },
  },
  { name: "Stats", path: "/app/stats" },
  { name: "Stats · seven-digit Daily quota", path: "/app/stats", afterOpen: sevenDigitQuota(false) },
  { name: "Stat", path: "/app/stats/:id", type: "stat" },
  { name: "Stat · seven-digit Daily quota", path: "/app/stats/:id", type: "stat", afterOpen: sevenDigitQuota(false) },
  { name: "Stat · an Entry's date and time", path: "/app/stats/:id", type: "stat", afterOpen: changeEntryWhen },
  { name: "Life Level", path: "/app/lifelevel" },
  { name: "Habit", path: "/app/lifelevel/:id", type: "habit" },
  // A logged row's date and time open in a dialog, in the Habit's ledger and in a Negative's dialog (ADR 0142).
  { name: "Habit · a row's date and time", path: "/app/lifelevel/:id", type: "habit", afterOpen: openRowMoment },
  {
    name: "Life Level · a Negative's dialog, a Completion's date and time",
    path: "/app/lifelevel",
    afterOpen: async (page) => {
      await workLocally(page);
      await page.getByRole("button", { name: "Edit or delete" }).first().click();
      await openRowMoment(page);
    },
  },
  { name: "Library", path: "/app/library", afterOpen: libraryGallery },
  { name: "Library · Nightstand", path: "/app/library", afterOpen: libraryNightstand },
  { name: "Author", path: "/app/library/authors/:id", type: "author" },
  // The Work rows: a work in progress, its Player in place of the cover (the Library's a 1,150-chapter run),
  // with every day History can carry set (ADR 0142).
  { name: "Library · Work", path: "/app/library/works/:id", type: "book", afterOpen: workInProgress({ partsTracked: true, partCount: 1150, caughtUpPart: 1028, ...HISTORY_DAYS, slot: 1, slottedOn: "2026-09-30" }, longBook(false)) },
  { name: "Library · Peek of a book with a long synopsis and series", path: "/app/library", afterOpen: longBook(true) },
  {
    // The Add dialog's Author Combobox, its list open over the seeded long-named Author (two letters: no Open Library lookup).
    name: "Library · Add · Author picker",
    path: "/app/library",
    afterOpen: async (page) => {
      await workLocally(page);
      await page.getByRole("button", { name: /^Add with details/ }).click();
      await page.getByRole("combobox", { name: /Author|Creator/ }).fill("wi");
      await expect(page.getByRole("listbox", { name: "Authors" }).getByRole("option").first()).toBeVisible();
    },
  },
  {
    // The QuickAdd's Combobox open over a long typed title and a stubbed Open Library hit.
    name: "Library · Quick add",
    path: "/app/library",
    afterOpen: async (page) => {
      await openQuickAdd(page);
      await expect(page.getByRole("option", { name: /^Looked-up title/ })).toBeVisible();
    },
  },
  { name: "Cinema", path: "/app/cinema", afterOpen: mediaGallery("movie") },
  { name: "Cinema · Playlists row", path: "/app/cinema", afterOpen: mediaPlaylists("movie") },
  { name: "Cinema · Opened playlist", path: "/app/cinema", afterOpen: openedPlaylist("movie") },
  // No TMDB key in the seed: the list holds the "Add …" row alone.
  { name: "Cinema · Work", path: "/app/cinema/works/:id", type: "movie", afterOpen: workInProgress() },
  { name: "Cinema · Quick add", path: "/app/cinema", afterOpen: openQuickAdd },
  { name: "Discotheque", path: "/app/discotheque", afterOpen: mediaGallery("music") },
  { name: "Discotheque · Playlists row", path: "/app/discotheque", afterOpen: mediaPlaylists("music") },
  { name: "Discotheque · Opened playlist", path: "/app/discotheque", afterOpen: openedPlaylist("music") },
  { name: "Discotheque · Work", path: "/app/discotheque/works/:id", type: "music", afterOpen: workInProgress({ partsTracked: true, size: 1100, caughtUpPart: 1028, finishedOn: HISTORY_DAYS.finishedOn }) },
  {
    // A stubbed MusicBrainz hit under the "Add …" row.
    name: "Discotheque · Quick add",
    path: "/app/discotheque",
    afterOpen: async (page) => {
      await openQuickAdd(page);
      await expect(page.getByRole("option", { name: /^Looked-up title/ })).toBeVisible();
    },
  },
  { name: "Arcade", path: "/app/arcade", afterOpen: arcadeGallery },
  // No RAWG key in the seed: the list holds the "Add …" row alone.
  { name: "Arcade · Work", path: "/app/arcade/works/:id", type: "game", afterOpen: workInProgress({ acquisition: "OWNED", ...HISTORY_DAYS }) },
  { name: "Arcade · Quick add", path: "/app/arcade", afterOpen: openQuickAdd },
  { name: "Quotes", path: "/app/quotes" },
  { name: "Museum", path: "/app/museum" },
  { name: "Museum · Exhibitions", path: "/app/museum", afterOpen: museumExhibitions },
  { name: "Exhibition", path: "/app/museum/e/:id", type: "exhibition" },
  { name: "People", path: "/app/people", afterOpen: longRelationship },
  {
    // A Drifting row (ADR 0131) with the longest name and Relationship: its "call · 120 days ago" stays on screen.
    name: "People · Drifting",
    path: "/app/people",
    afterOpen: async (page) => {
      await workLocally(page);
      await inCore(
        page,
        async (core, a: { long: string }) => {
          const day = new Date(Date.now() - 120 * 864e5).toISOString().slice(0, 10);
          const id = (await core.createDocument({ type: "contacts_person", title: `Drifting ${a.long}`, fields: { relationship: a.long } })).id as string;
          await core.createDocument({ type: "contacts_exchange", title: "", fields: { kind: "video", date: day, with: [id] } });
        },
        { long: LONG_WORD },
      );
      await expect(page.getByRole("region", { name: "Drifting" }).getByText("video call · 120 days ago")).toBeVisible();
    },
  },
  {
    // Add a person with the longest names a person could type: the two name inputs stack on a phone.
    name: "People · Add person",
    path: "/app/people",
    afterOpen: async (page) => {
      await workLocally(page);
      await openPalette(page);
      await page.keyboard.type("Add person");
      await page.getByRole("option", { name: /Add person/ }).first().click();
      const dialog = page.getByRole("dialog", { name: "Add a person" });
      await dialog.getByLabel("Given name").fill(longText("Given"));
      await dialog.getByLabel("Family name").fill(longText("Family"));
      await expect(dialog.getByLabel("Name", { exact: true })).not.toHaveValue("");
    },
  },
  {
    // The tidy-up notice and its dialog over a Person whose long title starts with a long alias.
    name: "People · Tidy given names",
    path: "/app/people",
    afterOpen: async (page) => {
      await workLocally(page);
      await inCore(
        page,
        async (core, a: { long: string }) => {
          await core.createDocument({ type: "contacts_person", title: `${a.long} Dupont`, fields: { aliases: [a.long, `${a.long} Annie`] } });
        },
        { long: LONG_WORD },
      );
      await page.getByRole("button", { name: "Tidy given names…" }).click();
      await expect(page.getByRole("dialog", { name: "Tidy given names" })).toBeVisible();
    },
  },
  { name: "Person", path: "/app/people/person/:id", type: "contacts_person", afterOpen: async (page) => { await longAddresses(page); await longContactDetails(page); } },
  { name: "Person · Edit", path: "/app/people/person/:id", type: "contacts_person", afterOpen: async (page) => { await longAddresses(page); await longContactDetails(page); await page.getByRole("button", { name: "Edit", exact: true }).click(); } },
  { name: "Places", path: "/app/places", afterOpen: longPlaces },
  { name: "Place", path: "/app/places/place/:id", type: "atlas_place", afterOpen: longPlaces },
  { name: "Places · Kinds", path: "/app/places", afterOpen: async (page) => { await longPlaces(page); await page.getByRole("button", { name: "Kinds", exact: true }).click(); await expect(page.getByRole("dialog", { name: "Kinds" })).toBeVisible(); } },
  { name: "Places · Add place", path: "/app/places", afterOpen: async (page) => { await longPlaces(page); await page.getByRole("button", { name: "Add place", exact: true }).click(); await expect(page.getByRole("dialog", { name: "Add a place" })).toBeVisible(); } },
  {
    name: "Places · Add place, a long address typed",
    path: "/app/places",
    afterOpen: async (page) => {
      await longPlaces(page);
      await page.getByRole("button", { name: "Add place", exact: true }).click();
      const dialog = page.getByRole("dialog", { name: "Add a place" });
      await dialog.getByLabel("Name").fill(`${longText("A name")} ${LONG_WORD}`);
      await dialog.getByLabel("Address").fill(`${longText("An address")} ${LONG_WORD}`);
      await dialog.getByRole("heading", { name: "Add a place" }).click();
      await expect(dialog.getByText(/^Not on the map yet/)).toBeVisible();
    },
  },
  { name: "Places · Add place, Here's places", path: "/app/places", afterOpen: openHere },
  { name: "Person · Add tie with a Person picked", path: "/app/people/person/:id", type: "contacts_person", afterOpen: tieDialogWithLongPerson },
  { name: "Person · Ties with a suggestion pending", path: "/app/people/person/:id", type: "contacts_person", afterOpen: tiesWithLongSuggestion },
  { name: "Person · Households", path: "/app/people/person/:id", type: "contacts_person", afterOpen: async (page) => { await longHouseholds(page); await expect(page.getByRole("link", { name: /^Another household/ })).toBeVisible(); } },
  { name: "Households", path: "/app/people/households", afterOpen: async (page) => { await longHouseholds(page); await expect(page.getByRole("link", { name: /^Another household/ })).toBeVisible(); } },
  { name: "Household", path: "/app/people/household/:id", type: "contacts_household", afterOpen: async (page) => { await workLocally(page); await expect(page.getByText("No members yet.")).toBeVisible(); } },
  { name: "Household · former members", path: "/app/people/household/:id", type: "contacts_household", afterOpen: async (page) => { await longHouseholds(page); await formerMember(page); } },
  { name: "Household · members", path: "/app/people/household/:id", type: "contacts_household", afterOpen: async (page) => { await longHouseholds(page); await expect(page.getByTestId("member").first()).toBeVisible(); } },
  // An Exchange (ADR 0131): its Peek with many People and the longest body, and the Log an exchange dialog from a Person's page.
  { name: "Exchange · Peek", path: "/app/people", afterOpen: longExchange(true) },
  { name: "Person · Log an exchange", path: "/app/people/person/:id", type: "contacts_person", afterOpen: longExchange(false) },
  { name: "Person · Last time", path: "/app/people/person/:id", type: "contacts_person", afterOpen: longLastTime },
  { name: "Thoughts", path: "/app/thoughts" },
  { name: "Thought", path: "/app/thoughts/:id", type: "thought" },
  { name: "Notes · Sources", path: "/app/notes" },
  { name: "Notes · Source", path: "/app/notes/s/:id", type: "source" },
  { name: "Notes · Note", path: "/app/notes/n/:id", type: "note" },
  { name: "Research", path: "/app/research" },
  { name: "Essay", path: "/app/research/e/:id", type: "essay" },
  { name: "Manuscripts", path: "/app/manuscripts" },
  { name: "Manuscript", path: "/app/manuscripts/m/:id", type: "manuscript" },
  { name: "Windows", path: "/app/sources" },
  { name: "Window", path: "/app/sources/:id", type: "window" },
  { name: "Workout", path: "/app/workout" },
  { name: "Workout timer", path: "/app/workout/run/:id", type: "workout" },
  { name: "Ledger", path: "/app/ledger" },
  { name: "Categorize", path: "/app/ledger/categorize", afterOpen: categorizeLongest },
  { name: "Categorize · nothing waiting", path: "/app/ledger/categorize", afterOpen: categorizeNothingWaiting },
  { name: "Targets", path: "/app/ledger/budget" },
  { name: "Targets · keyed in", path: "/app/ledger/budget", afterOpen: targetsKeyed },
  { name: "Money reports", path: "/app/ledger/reports" },
  { name: "Pocket", path: "/app/pocket" },
  { name: "Prices", path: "/app/prices" },
  { name: "Price product", path: "/app/prices/p/:id", type: "price_product" },
  { name: "Prices · needs amount", path: "/app/prices", afterOpen: openNeedsAmount },
  { name: "Prices · overview", path: "/app/prices?tab=overview" },
  { name: "Price product · edit", path: "/app/prices/p/:id", type: "price_product", afterOpen: openProductEdit },
  { name: "Price product · merge", path: "/app/prices/p/:id", type: "price_product", afterOpen: openProductMerge },
  { name: "Price product · two measures", path: "/app/prices/p/:id", type: "price_product", afterOpen: withTwoMeasures },
  { name: "Price product · two measures edit", path: "/app/prices/p/:id", type: "price_product", afterOpen: openTwoMeasuresEdit },
  { name: "Mood", path: "/app/mood" },
  { name: "Swear Jar", path: "/app/swearjar" },
  { name: "Knowledge · old link", path: "/app/languages" },
  { name: "Knowledge · Topics", path: "/module/languages/topics", afterOpen: workLocally },
  { name: "Knowledge · Topic · Practice", path: "/module/languages/topics/:id", type: "language" },
  { name: "Knowledge · Topic · Kept", path: "/module/languages/topics/:id/:section", type: "language", params: { section: "kept" } },
  { name: "Knowledge · Topic · Decks", path: "/module/languages/topics/:id/:section", type: "language", params: { section: "decks" } },
  { name: "Knowledge · Topic · Puzzles", path: "/module/languages/topics/:id/:section", type: "language", params: { section: "puzzles" } },
  { name: "Knowledge · Topic · Settings", path: "/module/languages/topics/:id/:section", type: "language", params: { section: "settings" }, afterOpen: withLongTallies },
  { name: "Knowledge · Decks with drafts", path: "/module/languages/topics/:id/:section", type: "language", params: { section: "decks" }, afterOpen: withDraftReview },
  { name: "Knowledge · Deck review", path: "/module/languages/topics/:id/:section", type: "language", params: { section: "decks" }, afterOpen: reviewingDrafts },
  { name: "Knowledge · Mixing decks", path: "/module/languages/topics/:id", type: "language", afterOpen: mixingDecks },
  { name: "Knowledge · Leeches", path: "/module/languages/topics/:id", type: "language", afterOpen: withLeeches },
  { name: "Knowledge · Typed attempt revealed", path: "/module/languages/topics/:id", type: "language", afterOpen: typedAttemptRevealed },
  { name: "Knowledge · Draft change and typed Recalls", path: "/module/languages/topics/:id/:section", type: "language", params: { section: "kept" }, afterOpen: wordWithDraftChange },
  { name: "Knowledge · Puzzles", path: "/module/languages/topics/:id/:section", type: "language", params: { section: "puzzles" }, afterOpen: withPuzzleWord },
  { name: "Knowledge · Puzzle player", path: "/module/languages/topics/:id/:section", type: "language", params: { section: "puzzles" }, afterOpen: playPuzzle },
  { name: "Knowledge · Puzzle played", path: "/module/languages/topics/:id/:section", type: "language", params: { section: "puzzles" }, afterOpen: givenUpPuzzle },
  { name: "Knowledge · Connections", path: "/module/languages/topics/:id/:section", type: "language", params: { section: "puzzles" }, afterOpen: withConnections },
  { name: "Knowledge · Connections player", path: "/module/languages/topics/:id/:section", type: "language", params: { section: "puzzles" }, afterOpen: playConnections },
  { name: "Knowledge · Crossword", path: "/module/languages/topics/:id/:section", type: "language", params: { section: "puzzles" }, afterOpen: playCrossword },
  { name: "Knowledge · Crossword played", path: "/module/languages/topics/:id/:section", type: "language", params: { section: "puzzles" }, afterOpen: givenUpCrossword },
  { name: "Knowledge · Puzzle focus mode · Wordle-like", path: "/module/languages", afterOpen: wordleInFocus },
  { name: "Knowledge · Puzzle focus mode · Connections", path: "/module/languages", afterOpen: connectionsInFocus },
  { name: "Knowledge · Puzzle focus mode · Crossword", path: "/module/languages", afterOpen: crosswordInFocus },
  { name: "Knowledge · Connections played", path: "/module/languages/topics/:id/:section", type: "language", params: { section: "puzzles" }, afterOpen: givenUpConnections },
];

async function firstOfType(page: Page, type: string): Promise<string> {
  return page.evaluate(
    async ({ coreUrl, type }) => {
      const core = await import(/* @vite-ignore */ coreUrl);
      const [doc] = await core.documentsOf(type);
      return doc?.id ?? "";
    },
    { coreUrl: CORE_URL, type },
  );
}

/** The Hub's empty stage (ADR 0133): every Window closed. The desk only; a phone has no Windows. */
async function closeAllWindows(page: Page) {
  if ((page.viewportSize()?.width ?? 0) < 768) return;
  await workLocally(page);
  // The Window may render after the first look, and the signed-out notice can land late: close until the stage is empty.
  await expect(async () => {
    await workLocally(page);
    for (const close of await page.getByRole("button", { name: /^Close / }).all()) await close.click({ timeout: 2000 });
    await expect(page.getByText("Nothing is open.")).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 20_000 });
}

/**
 * A Module in a 400px Window on the desk (ADR 0133): its narrow layout over the
 * long content, as a phone shows it, inside the Window. A phone has no Windows.
 */
async function inNarrowWindow(page: Page) {
  if ((page.viewportSize()?.width ?? 0) < 768) return;
  await workLocally(page);
  // A second Module from the Hub's index opens at 60% of the stage, in front.
  await page.getByRole("navigation", { name: "Hub" }).getByRole("link", { name: "World" }).click();
  const win = page.getByRole("region", { name: "World", exact: true });
  await expect(win).toBeVisible();
  const corner = win.locator("[data-window-corner]");
  const c = (await corner.boundingBox())!;
  const now = (await win.boundingBox())!;
  await page.mouse.move(c.x + 4, c.y + 4);
  await page.mouse.down();
  await page.mouse.move(c.x + 4 - (now.width - 400), c.y + 4, { steps: 3 });
  await page.mouse.up();
  await expect.poll(async () => Math.round((await win.boundingBox())!.width)).toBe(400);
}

async function open(page: Page, path: string): Promise<void> {
  await page.goto(path);
  await page.waitForLoadState("networkidle");
  await expect(page.locator("#root")).not.toBeEmpty();
}

/** Text reads against what is under it (axe `color-contrast`: 4.5:1, 3:1 for large text), checked on the light rows (#850). */
async function expectReadableText(page: Page, screen: string) {
  const { violations } = await new AxeBuilder({ page }).withRules(["color-contrast"]).analyze();
  const found = violations.flatMap((v) => v.nodes.map((n) => `${n.target.join(" ")} — ${n.failureSummary?.split("\n").slice(1).join(" ").trim()}`));
  expect(found, `${screen}: text below its contrast:\n  ${found.join("\n  ")}`).toEqual([]);
}

/**
 * Every form control has an accessible name (`label`) and its ARIA attributes hold
 * valid values (`aria-valid-attr-value`: an `aria-describedby` naming no element
 * fails it). It catches a control inside `Field` that drops the `id`,
 * `aria-describedby` or `aria-invalid` it is handed (#480): fix the component,
 * not the screen. Only those two rules, so the scan stays fast and deterministic.
 */
async function expectNamedControls(page: Page, screen: string) {
  const { violations } = await new AxeBuilder({ page }).withRules(["label", "aria-valid-attr-value"]).analyze();
  const found = violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.join(" ")} — ${n.failureSummary?.split("\n").slice(1).join(" ").trim()}`));
  expect(found, `${screen}: form controls without a name or with invalid ARIA:\n  ${found.join("\n  ")}`).toEqual([]);
}

/**
 * Every row again in Lifeline's light (#850), only when `SCREENS_LIGHT=1`: the
 * layout is the same in both (the same elements, in the same order), so the
 * nightly run keeps to dark and a change to colours runs these rows by hand
 * (`SCREENS_LIGHT=1 … -g "in light"`). They also check text contrast.
 */
const IN_LIGHT = !!process.env.SCREENS_LIGHT;

/**
 * Every screen in Lifeline's theme, each of Culture's pages once more in Culture's
 * and each of the Journal's in the Journal's, in dark and in its light version
 * (#851: a colour change there checks its contrast too), each of Money's pages in each of Money's looks,
 * dark and light (spec #953), and with `SCREENS_LIGHT=1` every screen again in light.
 */
const CASES: ScreenCase[] = [
  ...SCREENS,
  ...SCREENS.filter((s) => CULTURE_PAGE.test(s.path)).map((s) => ({ ...s, name: `${s.name}, in Culture's theme`, cultureTheme: true })),
  ...SCREENS.filter((s) => CULTURE_PAGE.test(s.path)).map((s) => ({ ...s, name: `${s.name}, in Culture's theme in light`, cultureTheme: true, light: true })),
  ...SCREENS.filter((s) => JOURNAL_PAGE.test(s.path)).map((s) => ({ ...s, name: `${s.name}, in the Journal's theme`, journalTheme: true })),
  ...SCREENS.filter((s) => JOURNAL_PAGE.test(s.path)).map((s) => ({ ...s, name: `${s.name}, in the Journal's theme in light`, journalTheme: true, light: true })),
  ...MONEY_LOOK_ROWS.flatMap((look) =>
    SCREENS.filter((s) => MONEY_PAGE.test(s.path)).flatMap((s) => [
      { ...s, name: `${s.name}, in ${look.name}`, moneyLook: look.id },
      { ...s, name: `${s.name}, in ${look.name} in light`, moneyLook: look.id, light: true },
    ]),
  ),
  ...(IN_LIGHT ? SCREENS.map((s) => ({ ...s, name: `${s.name}, in light`, light: true })) : []),
];

for (const screen of CASES) {
  test(`${screen.name} holds long content`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    let path = screen.path;
    if (screen.type) {
      await open(page, "/settings");
      const id = await firstOfType(page, screen.type);
      expect(id, `a seeded ${screen.type}`).not.toBe("");
      path = path.replace(":id", id);
    }
    for (const [k, v] of Object.entries(screen.params ?? {})) path = path.replace(`:${k}`, v);
    const desk = !!screen.moneyLook && (page.viewportSize()?.width ?? 0) >= 768;
    if (desk) await page.setViewportSize(DESK_SIZES[0]);
    await open(page, path);
    if (screen.moneyLook) await moneyInItsLook(page, screen.moneyLook);
    if (screen.cultureTheme) await cultureInItsTheme(page);
    if (screen.journalTheme) await journalInItsTheme(page);
    if (screen.light) await lifelineInLight(page);
    await screen.afterOpen?.(page);
    await expectNoBrokenLayout(page, screen.name);
    await expectNamedControls(page, screen.name);
    if (screen.light || screen.moneyLook) await expectReadableText(page, screen.name);
    if (desk) {
      await page.setViewportSize(DESK_SIZES[1]);
      await expectNoBrokenLayout(page, `${screen.name} on a full screen`);
      await expectReadableText(page, `${screen.name} on a full screen`);
    }
    expect(errors, `no uncaught errors:\n  ${errors.join("\n  ")}`).toEqual([]);
  });
}

test("the Document page holds long content for every type", async ({ page }) => {
  test.setTimeout(600_000);
  await open(page, "/settings");
  const docs = await page.evaluate(async (coreUrl) => {
    const core = await import(/* @vite-ignore */ coreUrl);
    const out: { type: string; id: string }[] = [];
    for (const def of core.allDocumentTypes()) {
      const [doc] = await core.documentsOf(def.id);
      if (doc) out.push({ type: def.id, id: doc.id });
    }
    return out;
  }, CORE_URL);
  const broken: string[] = [];
  for (const { type, id } of docs) {
    await open(page, `/vault/d/${id}`);
    for (const p of await layoutProblems(page)) broken.push(`${type}: ${p}`);
  }
  expect(broken, `the Document page has broken layout:\n  ${broken.join("\n  ")}`).toEqual([]);
});

test("every screen has a row in this file", async ({ page }) => {
  await open(page, "/settings");
  const registered = await page.evaluate(async (coreUrl) => {
    const core = await import(/* @vite-ignore */ coreUrl);
    // A path the dev server serves, not one on disk: typed as a plain string, it is not resolved.
    const shellsUrl: string = "/src/modules/shells.ts";
    const { MODULE_SHELLS } = await import(/* @vite-ignore */ shellsUrl);
    const routes: string[] = [];
    for (const s of core.screensOf()) routes.push(core.screenRoute(s));
    for (const f of core.frames()) for (const s of core.screensOf(f.id)) routes.push(core.screenRoute(s));
    for (const m of core.MODULES) {
      routes.push(core.moduleHome(m));
      for (const p of MODULE_SHELLS[m.id]?.pages ?? []) if (p.path) routes.push(`/module/${m.id}/${p.path}`);
    }
    for (const s of core.SURFACES) routes.push(s.path);
    for (const p of core.CALENDAR_PLACES) routes.push(core.calendarPlaceHref(p.id));
    return routes;
  }, CORE_URL);
  const covered = new Set(SCREENS.map((s) => s.path));
  // A Module whose home is a frame lands on that frame's home screen, covered above.
  const missing = registered.filter((r) => !covered.has(r) && r !== "/vault" && r !== "/calendar");
  expect(missing, "screens without a long-content layout test — add them to SCREENS in e2e/screens.spec.ts").toEqual([]);
});

import { expect, type Page } from "@playwright/test";
import { test } from "./support/test";
import { inCore } from "./support/core";

/**
 * Money's Targets, the Budget with a pad (spec #951): choose a Category, key
 * its Target in, set it for the month shown, and the next month keeps its
 * standing Target. The live Target, Usual, a failed save and the rest are
 * `BudgetScreen.test.tsx`'s.
 */

async function workLocally(page: Page) {
  const local = page.getByRole("button", { name: "Work locally" });
  await local.waitFor({ timeout: 3000 }).then(() => local.click(), () => {});
}

/** One expense Category, "Groceries", with a standing Target of €400 and €150 spent today, and no other Category. */
async function groceries(page: Page) {
  await inCore(
    page,
    async (core) => {
      for (const type of ["ledger_allocation", "ledger_category"]) for (const d of await core.documentsOf(type)) await core.removeDocument(d.id);
      const c = await core.putDocument({ type: "ledger_category", title: "Groceries", kind: "expense", group: "", target: 40_000, accumulating: false });
      await core.putDocument({ type: "ledger_transaction", title: "", kind: "expense", date: core.todayStr(), amount: 15_000, accountId: "", fromAccountId: "", toAccountId: "", categoryId: c.id, payee: "Corner shop", note: "", importId: "" });
    },
    undefined,
  );
}

test("set a Target for one month on the pad", async ({ page }) => {
  await page.goto("/app/ledger/budget");
  await workLocally(page);
  await groceries(page);
  const main = page.locator("main");
  await expect(main.getByRole("heading", { name: "Targets", level: 1 })).toBeVisible();
  const row = main.locator("[data-target-row]").filter({ hasText: "Groceries" });
  await expect(row.locator("[data-target-left]")).toHaveText("€250.00");

  await row.locator("[data-target-choose]").click();
  const pad = page.locator("[data-pad]");
  await expect(pad.locator("[data-pad-amount]")).toHaveText("€400.00");
  for (const k of ["5", "00", "00"]) await pad.getByRole("button", { name: k, exact: true }).click();
  await expect(pad.locator("[data-pad-amount]")).toHaveText("€500.00");
  await expect(row.locator("[data-target-left]")).toHaveText("€350.00");

  await pad.getByRole("button", { name: /^Set for / }).click();
  await expect(page.locator("[data-sonner-toast]").filter({ hasText: "Groceries: €500.00" })).toBeVisible();
  await expect(row).toContainText("this month only");
  await expect(row.locator("[data-target-of]")).toHaveText("of €500.00");

  // The next month keeps the standing Target.
  await main.getByRole("button", { name: "Next month" }).click();
  await expect(row.locator("[data-target-of]")).toHaveText("of €400.00");
  await expect(row).not.toContainText("this month only");
});

test("a chosen Category's Transactions are one tap away", async ({ page }) => {
  await page.goto("/app/ledger/budget");
  await workLocally(page);
  await groceries(page);
  const row = page.locator("main [data-target-row]").filter({ hasText: "Groceries" });
  await row.locator("[data-target-choose]").click();
  await row.getByRole("link", { name: "Transactions" }).click();
  await expect(page).toHaveURL(/\/app\/ledger\?category=/);
  await expect(page.locator("main").getByText("Corner shop")).toBeVisible();
  await expect(page.locator("main").getByRole("combobox").filter({ hasText: "Groceries" })).toBeVisible();
});

test("uncategorized spending leads to Categorize", async ({ page }) => {
  await page.goto("/app/ledger/budget");
  await workLocally(page);
  await groceries(page);
  await inCore(
    page,
    async (core) => {
      await core.putDocument({ type: "ledger_transaction", title: "", kind: "expense", date: core.todayStr(), amount: 1_234, accountId: "", fromAccountId: "", toAccountId: "", categoryId: "", payee: "Market stall", note: "", importId: "" });
    },
    undefined,
  );
  const main = page.locator("main");
  await main.getByRole("link", { name: /Uncategorized spending/ }).click();
  await expect(page).toHaveURL(/\/app\/ledger\/categorize$/);
  // In the waiting list, not the one shown: the store may hold another of today's.
  await expect(main.locator("[data-categorize-list]")).toContainText("Market stall");

  // The Transactions place still opens filtered at its own address.
  await page.goto("/app/ledger?uncategorized=1");
  await workLocally(page);
  await expect(main.getByText("Market stall")).toBeVisible();
  await expect(main.getByText("Corner shop")).toBeHidden();
  await expect(main.getByRole("button", { name: /^Uncategorized/ })).toHaveAttribute("aria-pressed", "true");
});

test("on a phone, the pad opens for a chosen Category, which stays above it, and Cancel closes it", { tag: "@phone" }, async ({ page }) => {
  await page.setViewportSize({ width: 400, height: 800 });
  await page.goto("/app/ledger/budget");
  await workLocally(page);
  await groceries(page);
  // Enough Categories before it (by name) that Groceries is chosen from down a scrolled page.
  await inCore(
    page,
    async (core) => {
      for (let i = 0; i < 12; i++) await core.putDocument({ type: "ledger_category", title: `Bills ${i}`, kind: "expense", group: "", target: 1_000, accumulating: false });
      await core.putDocument({ type: "ledger_category", title: "Salary", kind: "income", group: "", target: 0, accumulating: false });
    },
    undefined,
  );
  const main = page.locator("main");
  const row = main.locator("[data-target-row]").filter({ hasText: "Groceries" });
  await expect(main.locator("[data-target-row]")).toHaveCount(13);
  const pad = page.locator("[data-pad]");
  await expect(pad).toBeHidden();

  await row.locator("[data-target-choose]").click();
  await expect(pad).toBeInViewport({ ratio: 1 });
  await expect(row.locator("[data-target-choose]")).toBeInViewport({ ratio: 1 });
  // The Category above the pad, and the pad right above the Phone dock.
  const padBox = (await pad.boundingBox())!;
  const rowBox = (await row.boundingBox())!;
  expect(rowBox.y + rowBox.height).toBeLessThanOrEqual(padBox.y);
  const dock = (await page.locator("[data-phone-dock-line]").boundingBox())!;
  expect(padBox.y + padBox.height).toBeLessThanOrEqual(dock.y + 1);
  expect(dock.y - (padBox.y + padBox.height)).toBeLessThan(24);
  // Every target is thumb-sized.
  const targets = page.locator("main button, main a, [data-phone-dock-line] button");
  for (const one of await targets.all()) {
    const box = await one.boundingBox();
    if (box) expect(box.height, `"${(await one.textContent()) || (await one.getAttribute("aria-label"))}" is at least 44 px high`).toBeGreaterThanOrEqual(43.5);
  }

  for (const k of ["5", "00"]) await pad.getByRole("button", { name: k, exact: true }).click();
  await pad.getByRole("button", { name: "Cancel" }).click();
  await expect(pad).toBeHidden();
  await expect(row.locator("[data-target-of]")).toHaveText("of €400.00");
  await expect(row.locator("[data-target-choose]")).toBeInViewport({ ratio: 1 });
});

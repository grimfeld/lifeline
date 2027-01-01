import { expect } from "@playwright/test";
import { test } from "./support/test";
import { inCore } from "./support/core";
import { workLocally } from "./support/journal";

/**
 * Categorize (spec #950): the uncategorized Transactions one at a time. A
 * pick files one and shows the next; Skip leaves one waiting. Which comes
 * next, what would be left and the focus after each act are
 * `categorize.test.ts`'s and `CategorizeScreen.test.tsx`'s.
 */
test("files one Transaction, skips one and files one by its key", async ({ page }) => {
  await page.goto("/app/ledger/categorize");
  await workLocally(page);
  // Dated after anything else the store holds, so they come first (newest first).
  const ids = await inCore(
    page,
    async (core) => {
      const put = async (d: Record<string, unknown>) => (await core.putDocument({ title: "", ...d } as never)).id as string;
      const account = await put({ type: "ledger_account", title: "E2E Checking", flavor: "checking", openingBalance: 0, archived: false, importMapping: null });
      const food = await put({ type: "ledger_category", title: "E2E Food", kind: "expense", group: "", target: 0, accumulating: false });
      const tx = (payee: string, date: string) => put({ type: "ledger_transaction", kind: "expense", date, amount: 1250, accountId: account, fromAccountId: "", toAccountId: "", categoryId: "", payee, note: "", importId: "", paypalId: "", bankPayee: "" });
      return { food, bakery: await tx("E2E Bakery", "2099-12-31"), cinema: await tx("E2E Cinema", "2099-12-30"), garage: await tx("E2E Garage", "2099-12-29") };
    },
    undefined,
  );
  const main = page.locator("main");
  await expect(main.getByText("E2E Bakery", { exact: true })).toBeVisible();

  await main.getByRole("group", { name: "Categories" }).getByRole("button", { name: /^E2E Food/ }).click();
  await expect(main.getByText("E2E Cinema", { exact: true })).toBeVisible();
  await expect(main.getByRole("status")).toContainText("Filed E2E Bakery under E2E Food");

  await main.getByRole("button", { name: "Skip" }).click();
  await expect(main.getByRole("status")).toContainText("Skipped E2E Cinema");
  await expect(main.getByText("E2E Garage", { exact: true })).toBeVisible();
  await expect(main.getByText("E2E Cinema", { exact: true })).toBeHidden();

  const categoryOf = (id: string) => inCore(page, async (core, docId: string) => ((await core.getDocument(docId)) as unknown as { categoryId: string }).categoryId, id);
  expect(await categoryOf(ids.bakery)).toBe(ids.food);
  expect(await categoryOf(ids.cinema)).toBe("");

  // By key, in the shell's front Window (ADR 0133): nothing is suggested, so 1 is the first Category.
  await page.keyboard.press("1");
  await expect(main.getByRole("status")).toContainText("Filed E2E Garage under E2E Food");
  expect(await categoryOf(ids.garage)).toBe(ids.food);
});

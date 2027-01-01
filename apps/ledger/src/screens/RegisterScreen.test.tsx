// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { expect, it } from "vitest";
import { putDocument } from "@lifeline/core";
import { has, peekTests, show, until } from "@lifeline/parts/testing";
import { ledgerApp } from "../index";
import { RegisterScreen } from "./RegisterScreen";

peekTests([ledgerApp]);

it("leads from the Uncategorized banner to Categorize, and keeps the Uncategorized filter", async () => {
  await putDocument({ type: "ledger_transaction", title: "", kind: "expense", date: "2026-03-20", amount: 1_250, accountId: "", fromAccountId: "", toAccountId: "", categoryId: "", payee: "Bakery", note: "", importId: "", paypalId: "", bankPayee: "" } as never);
  await show(<RegisterScreen />);
  const banner = () => [...document.querySelectorAll<HTMLAnchorElement>("a")].find((a) => a.textContent?.includes("1 uncategorized transaction"));
  expect(await until(() => !!banner())).toBe(true);
  expect(banner()!.getAttribute("href")).toBe("/app/ledger/categorize");
  expect(has(/^Uncategorized/, "button")).toBe(true);
});

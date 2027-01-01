// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { expect, it, vi } from "vitest";
import { getDocument, putDocument } from "@lifeline/core";
import { click, control, has, peekTests, show, showWithToasts, until } from "@lifeline/parts/testing";
import { ledgerApp } from "../index";
import type { Transaction } from "../domain/types";
import { RegisterScreen } from "./RegisterScreen";

/** The save of this payee's Transaction is refused; the rest go through. */
const saves = vi.hoisted(() => ({ fail: "" }));
vi.mock("../data/repo", async (original) => {
  const repo = await original<typeof import("../data/repo")>();
  return {
    ...repo,
    categorizeTransaction: async (id: string, categoryId: string) => {
      if (id === saves.fail) throw new Error("offline");
      return repo.categorizeTransaction(id, categoryId);
    },
  };
});

peekTests([ledgerApp]);

const put = async (d: Record<string, unknown>) => (await putDocument({ title: "", body: "", ...d } as never)).id;
const spend = (payee: string, categoryId = "") => put({ type: "ledger_transaction", kind: "expense", date: "2026-03-20", amount: 500, accountId: "", fromAccountId: "", toAccountId: "", categoryId, payee, note: "", importId: "", paypalId: "", bankPayee: "" });
const said = () => document.body.textContent ?? "";

it("sweeps the inbox from the banner, saying how many were filed and how many a never rule left", async () => {
  const food = await put({ type: "ledger_category", title: "Food", kind: "expense", group: "", target: 0, accumulating: false });
  await put({ type: "ledger_rule", match: "amazon", mode: "contains", kind: "both", categoryId: "", never: true });
  await spend("Bakery", food);
  const bakery = await spend("Bakery");
  await spend("Amazon");
  await showWithToasts(<RegisterScreen />);
  await until(() => has(/Auto-categorize/, "button"));
  await click(control(/Auto-categorize/, "button"));
  expect(await until(() => said().includes("Categorized 1 of 2 — 1 left alone by a never rule"))).toBe(true);
  expect((await getDocument<Transaction>(bakery))?.categoryId).toBe(food);
});

it("says where a sweep from the banner stopped", async () => {
  const food = await put({ type: "ledger_category", title: "Food", kind: "expense", group: "", target: 0, accumulating: false });
  await spend("Bakery", food);
  saves.fail = await spend("Bakery");
  await showWithToasts(<RegisterScreen />);
  await until(() => has(/Auto-categorize/, "button"));
  await click(control(/Auto-categorize/, "button"));
  expect(await until(() => said().includes("Auto-categorize stopped after 0 of 1: offline"))).toBe(true);
});

it("leads from the Uncategorized banner to Categorize, and keeps the Uncategorized filter", async () => {
  await putDocument({ type: "ledger_transaction", title: "", kind: "expense", date: "2026-03-20", amount: 1_250, accountId: "", fromAccountId: "", toAccountId: "", categoryId: "", payee: "Bakery", note: "", importId: "", paypalId: "", bankPayee: "" } as never);
  await show(<RegisterScreen />);
  const banner = () => [...document.querySelectorAll<HTMLAnchorElement>("a")].find((a) => a.textContent?.includes("1 uncategorized transaction"));
  expect(await until(() => !!banner())).toBe(true);
  expect(banner()!.getAttribute("href")).toBe("/app/ledger/categorize");
  expect(has(/^Uncategorized/, "button")).toBe(true);
});

// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { act, useState } from "react";
import { expect, it } from "vitest";
import { putDocument } from "@lifeline/core";
import { click, control, fill, has, peekTests, settle, show, until } from "@lifeline/parts/testing";
import { ledgerApp } from "../index";

/** The Command's dialog: which Account first, then today's Import (spec #952). */
peekTests([ledgerApp]);

const account = (title: string, more: Record<string, unknown> = {}) => putDocument({ type: "ledger_account", title, body: "", flavor: "checking", openingBalance: 0, archived: false, importMapping: null, ...more } as never);
const said = () => document.body.textContent ?? "";

/** A button that runs the Command, as the palette does: its dialog mounted while open. */
function Opener() {
  const Flow = ledgerApp.commands!.find((c) => c.title === "Import statement")!.dialog!;
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Run
      </button>
      {open && <Flow open onOpenChange={setOpen} />}
    </>
  );
}

async function run() {
  const button = control("Run", "button");
  button.focus();
  await click(button);
}

it("asks which Account when there are several, by name, and opens Import into the one chosen", async () => {
  await account("Savings");
  await account("Checking");
  await account("Old card", { archived: true });
  await show(<Opener />);
  await run();
  expect(await until(() => has("Savings", "button"))).toBe(true);
  expect(has("Checking", "button")).toBe(true);
  expect(said().indexOf("Checking")).toBeLessThan(said().indexOf("Savings"));
  expect(said()).not.toContain("Old card");
  await click(control("Savings", "button"));
  expect(await until(() => said().includes("Import into Savings"))).toBe(true);
});

it("doesn't ask with a single Account, and still doesn't once others are archived", async () => {
  await account("Checking");
  await account("Old card", { archived: true });
  await show(<Opener />);
  await run();
  expect(await until(() => said().includes("Import into Checking"))).toBe(true);
  expect(said()).not.toContain("Which Account");
});

it("stays on the Account it opened on when another arrives meanwhile", async () => {
  await account("Checking");
  await show(<Opener />);
  await run();
  expect(await until(() => said().includes("Import into Checking"))).toBe(true);
  await account("Savings");
  await settle(100);
  expect(said()).toContain("Import into Checking");
});

it.each([
  ["no Account", []],
  ["only archived Accounts", ["Old card"]],
])("with %s offers to add one, and goes on to Import into it", async (_, archived) => {
  for (const title of archived) await account(title, { archived: true });
  await show(<Opener />);
  await run();
  expect(await until(() => has("New account", "button"))).toBe(true);
  expect(said()).not.toContain("Old card");
  await click(control("New account", "button"));
  await fill("Name", "Checking");
  await click(control("Add account", "button"));
  expect(await until(() => said().includes("Import into Checking"))).toBe(true);
});

it("comes back to the step when the new Account is cancelled", async () => {
  await show(<Opener />);
  await run();
  await until(() => has("New account", "button"));
  await click(control("New account", "button"));
  // The new Account dialog is over the step: its Cancel is the later one.
  await click([...document.querySelectorAll("button")].filter((b) => b.textContent === "Cancel").at(-1)!);
  expect(await until(() => has("New account", "button") && !has("Add account", "button"))).toBe(true);
});

it("starts again at the Account step after closing, each Account with its own saved mapping", async () => {
  const mapping = { dateCol: 0, amountCol: 1, payeeCol: 2, noteCol: null, idCol: null, dateFormat: "DMY", decimal: "comma", invert: false, skipHeader: true };
  await account("Checking", { importMapping: { ...mapping, dateFormat: "YMD" } });
  await account("Savings", { importMapping: { ...mapping, dateFormat: "MDY" } });
  await show(<Opener />);
  for (const [title, format] of [["Checking", "Year-Month-Day"], ["Savings", "Month-Day-Year"]] as const) {
    await run();
    await until(() => has(title, "button"));
    await click(control(title, "button"));
    await until(() => said().includes(`Import into ${title}`));
    await handOver("Date,Amount,Payee\n2026-03-01,-5,Bakery\n");
    expect(await until(() => has("Date format"))).toBe(true);
    expect(control("Date format").textContent).toBe(format);
    await click(control("Cancel", "button"));
    await until(() => !has("Cancel", "button"));
  }
});

it("gives the focus back to its opener when Import, reached through the step, is cancelled", async () => {
  await account("Checking");
  await account("Savings");
  await show(<Opener />);
  await run();
  await until(() => has("Savings", "button"));
  control("Savings", "button").focus();
  await click(control("Savings", "button"));
  await until(() => said().includes("Import into Savings"));
  await settle(50);
  // Focus is in Import, not left behind it.
  expect(!!document.activeElement?.closest("[role=dialog]")).toBe(true);
  await click(control("Cancel", "button"));
  expect(await until(() => document.activeElement === control("Run", "button"))).toBe(true);
});

/** Pick a bank file in Import's file field. */
async function handOver(text: string) {
  const input = document.querySelector<HTMLInputElement>("input[type=file]")!;
  Object.defineProperty(input, "files", { configurable: true, value: [{ name: "bank.csv", text: async () => text }] });
  await act(async () => void input.dispatchEvent(new Event("change", { bubbles: true })));
}

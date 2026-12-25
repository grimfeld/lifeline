// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { expect, it } from "vitest";
import { click, control, fill, has, leave, peekNew, peekTests, stored } from "@lifeline/parts/testing";
import { statsApp } from "../index";

/** A Stat's Peek writes its own Fields through `editStat` (ADR 0085); the Daily quota is an Additive Stat's only (ADR 0139). */
peekTests([statsApp]);

const stat = (kind: string, more: Record<string, unknown> = {}) =>
  peekNew({ type: "stat", title: "Push-ups", kind, unit: "", color: "blue", defaultIncrement: 0, universeSize: 0, items: [], tags: [], ...more }).then((ids) => ids[0]!);

it("an Additive Stat's Daily quota is edited in its Peek", async () => {
  const id = await stat("additive", { unit: "reps" });
  await fill("Daily quota", "100");
  await leave("Daily quota");
  expect(await stored(id, "quota")).toBe(100);
});

it("emptying the Daily quota, or a zero or negative one, removes it", async () => {
  const id = await stat("additive", { quota: 100 });
  expect((control("Daily quota") as HTMLInputElement).value).toBe("100");
  await fill("Daily quota", "");
  await leave("Daily quota");
  expect(await stored(id, "quota")).toBe(0);
  await fill("Daily quota", "-3");
  await leave("Daily quota");
  expect(await stored(id, "quota")).toBe(0);
});

it("another edit in the Peek keeps the Quota", async () => {
  const id = await stat("additive", { unit: "reps", quota: 100 });
  await fill("Unit", "push-ups");
  await leave("Unit");
  expect(await stored(id, "unit")).toBe("push-ups");
  expect(await stored(id, "quota")).toBe(100);
  await click(control("green"));
  expect(await stored(id, "color")).toBe("green");
  expect(await stored(id, "quota")).toBe(100);
});

it("other kinds' Peeks have no Daily quota, and one written there is dropped on save", async () => {
  for (const kind of ["measurement", "collection"]) {
    await stat(kind);
    expect(has("Daily quota")).toBe(false);
  }
  const id = await stat("boolean", { quota: 100 });
  expect(has("Daily quota")).toBe(false);
  await click(control("green"));
  expect(await stored(id, "color")).toBe("green");
  expect(await stored(id, "quota")).toBe(0);
});

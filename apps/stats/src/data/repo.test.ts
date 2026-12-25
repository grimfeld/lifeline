import "fake-indexeddb/auto";
import { afterEach, beforeAll, expect, it } from "vitest";
import { documentsTable, documentsWhere, initApps } from "@lifeline/core";
import { statsApp } from "../index";
import { STAT_ENTRY, type Stat } from "../domain/types";
import { addEntry, logAmount } from "./repo";

/** The quick-log and Log dialog's log: it says when this Entry is the one that meets today's Daily quota (ADR 0139). */
beforeAll(() => initApps([statsApp]));
afterEach(() => documentsTable().clear());

const stat = { id: "s1", title: "Push-ups", quota: 100 } as Stat;
const now = () => new Date().toISOString();
const yesterday = () => new Date(Date.now() - 864e5).toISOString();
const count = async () => (await documentsWhere(STAT_ENTRY, "statId", stat.id)).length;

it("says the quota is met on the log that takes today to it, and on no other", async () => {
  expect(await logAmount(stat, 60, now())).toBeNull();
  expect(await logAmount(stat, 40, now())).toBe("Push-ups: daily quota met, 100 / 100");
  expect(await logAmount(stat, 10, now())).toBeNull();
  expect(await count()).toBe(3);
});

it("gives the real amount when the log goes past the quota", async () => {
  await addEntry({ statId: stat.id, value: 60, ts: now() });
  expect(await logAmount(stat, 70, now())).toBe("Push-ups: daily quota met, 130 / 100");
});

it("says nothing for a log on another day, or a Stat with no quota", async () => {
  expect(await logAmount(stat, 150, yesterday())).toBeNull();
  expect(await logAmount({ ...stat, quota: 0 }, 150, now())).toBeNull();
  expect(await count()).toBe(2);
});

it("announces it once for two quick taps", async () => {
  const said = await Promise.all([logAmount(stat, 100, now()), logAmount(stat, 100, now())]);
  expect(said).toEqual(["Push-ups: daily quota met, 100 / 100", null]);
});

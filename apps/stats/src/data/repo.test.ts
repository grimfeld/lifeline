import "fake-indexeddb/auto";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { documentsOf, documentsTable, documentsWhere, initApps, patchDocument, putDocument } from "@lifeline/core";
import { statsApp } from "../index";
import { daylogEntries } from "../domain/daylog";
import { STAT, STAT_ENTRY, type Entry, type Stat, type StatKind } from "../domain/types";
import { addEntry, changeEntryWhen, logAmount } from "./repo";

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

/** Correcting when an Entry happened (ADR 0142), from its Stat's page. */
describe("changeEntryWhen", () => {
  // Wed 16 Sep 2026, 09:00 local: noon today is still to come.
  const at = (day: number, hour: number, minute = 0) => new Date(2026, 8, day, hour, minute).toISOString();
  afterEach(() => vi.useRealTimers());

  async function logged(kind: StatKind) {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date(2026, 8, 16, 9) });
    const s = await putDocument<Stat>({ type: STAT, title: "Run", kind, unit: "", color: "blue", defaultIncrement: 0, quota: 0, universeSize: 0, items: [] });
    await addEntry({ statId: s.id, value: 5, ts: at(15, 8) });
    const [entry] = await documentsOf<Entry>(STAT_ENTRY);
    return { s, entry: entry! };
  }
  const stored = async () => (await documentsOf<Entry>(STAT_ENTRY))[0]!;

  it("moves the Entry, and the Daylog shows it on the new day only", async () => {
    const { s, entry } = await logged("additive");
    await changeEntryWhen(entry.id, at(10, 18, 30));
    const after = await stored();
    expect(after).toMatchObject({ ts: at(10, 18, 30), value: 5, statId: s.id });
    expect(daylogEntries([s], [after], "2026-09-10").map((i) => i.time)).toEqual(["18:30"]);
    expect(daylogEntries([s], [after], "2026-09-15")).toEqual([]);
  });

  it("refuses a time later than now, keeping the stored one", async () => {
    const { entry } = await logged("measurement");
    await expect(changeEntryWhen(entry.id, at(16, 9, 1))).rejects.toThrow("A time still to come can't be picked.");
    await expect(changeEntryWhen(entry.id, at(17, 8))).rejects.toThrow("still to come");
    expect((await stored()).ts).toBe(at(15, 8));
    await changeEntryWhen(entry.id, at(16, 9));
    expect((await stored()).ts).toBe(at(16, 9));
  });

  it("keeps noon for a yes/no Stat, today included, and refuses a day after today", async () => {
    const { entry } = await logged("boolean");
    await changeEntryWhen(entry.id, at(16, 0));
    expect((await stored()).ts).toBe(at(16, 12));
    await expect(changeEntryWhen(entry.id, at(17, 0))).rejects.toThrow("A day still to come can't be picked.");
    expect((await stored()).ts).toBe(at(16, 12));
  });

  it("keeps a change made to the Entry at the same moment", async () => {
    const { entry } = await logged("additive");
    await Promise.all([changeEntryWhen(entry.id, at(10, 8)), patchDocument(entry.id, { value: 9 })]);
    expect(await stored()).toMatchObject({ ts: at(10, 8), value: 9 });
  });

  it("refuses what is no moment, or no Entry", async () => {
    const { s, entry } = await logged("additive");
    await expect(changeEntryWhen(entry.id, "")).rejects.toThrow("Pick a day");
    await expect(changeEntryWhen(s.id, at(10, 8))).rejects.toThrow("That entry is gone");
  });
});

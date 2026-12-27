// @vitest-environment jsdom
// The App's index pulls in its screens, which need a DOM.
import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { documentsOf, documentsTable, initApps, patchDocument, removeDocument } from "@lifeline/core";
import { lifelevelApp } from "../index";
import { computeProgression } from "../domain/progression";
import type { HabitCompletion, NegativeCompletion } from "../domain/types";
import { daylogItems, dayKeyOf } from "../domain/daylog";
import { addHabit, addNegative, allHabits, allNegatives, completeHabit, deleteHabit, deleteNegative, logNegative, setCompletionWhen } from "./repo";

initApps([lifelevelApp]);

beforeEach(async () => {
  await documentsTable().clear();
});

const habit = (title: string) => addHabit({ title, difficulty: "easy", tags: [] });
const fixedNegative = (title: string, affectsHabitId: string) => addNegative({ title, gravity: "minor", affectsHabitId, tags: [] });

/** The ledger's rows and everything derived from them, as the App reads them. */
async function snapshot() {
  const [habits, negatives, hc, nc] = await Promise.all([
    allHabits(),
    allNegatives(),
    documentsOf<HabitCompletion>("habit_completion"),
    documentsOf<NegativeCompletion>("negative_completion"),
  ]);
  const derived = computeProgression(habits, negatives, hc, nc, new Date());
  return { hc, nc, habits: derived.habits.map((h) => [h.habitId, h.level, h.completionCount]) };
}

describe("deleting a Habit through removeDocument (ADR 0026)", () => {
  it("takes its own Completions and every Negative Completion that hit it, and leaves the rest", async () => {
    const run = await habit("Run");
    const read = await habit("Read");
    const slip = await fixedNegative("Slip", run);
    const doom = await fixedNegative("Doomscroll", read);
    await completeHabit(run);
    await completeHabit(read);
    await logNegative(slip);
    await logNegative(doom);

    await removeDocument(run); // a Base's bulk delete or the Vault's, not the App's own

    const { hc, nc } = await snapshot();
    expect(hc.map((c) => c.habitId)).toEqual([read]);
    expect(nc.map((c) => c.affectedHabitId)).toEqual([read]);
  });
});

describe("deleting a Negative through removeDocument (ADR 0026)", () => {
  it("takes its own Completions and leaves other Negatives' alone", async () => {
    const run = await habit("Run");
    const slip = await fixedNegative("Slip", run);
    const doom = await fixedNegative("Doomscroll", run);
    await logNegative(slip);
    await logNegative(doom);

    await removeDocument(slip);

    const { nc } = await snapshot();
    expect(nc.map((c) => c.negativeId)).toEqual([doom]);
  });
});

describe("the App's own delete", () => {
  async function seed() {
    const run = await habit("Run");
    const read = await habit("Read");
    const slip = await fixedNegative("Slip", run);
    for (const id of [run, run, read]) await completeHabit(id);
    await logNegative(slip);
    return { run, slip };
  }

  it("derives the same levels and debt as the generic delete", async () => {
    let seeded = await seed();
    await deleteHabit(seeded.run);
    await deleteNegative(seeded.slip);
    const viaApp = await snapshot();

    await documentsTable().clear();
    seeded = await seed();
    await removeDocument(seeded.run);
    await removeDocument(seeded.slip);
    const viaCore = await snapshot();

    // Ids differ between the two seeds; compare the shape of what is left.
    expect(viaCore.hc.length).toBe(viaApp.hc.length);
    expect(viaCore.nc.length).toBe(viaApp.nc.length);
    expect(viaCore.habits.map(([, level, count]) => [level, count])).toEqual(viaApp.habits.map(([, level, count]) => [level, count]));
    expect(viaCore.hc).toHaveLength(1);
    expect(viaCore.nc).toHaveLength(0);
  });
});

describe("correcting when something happened (ADR 0142)", () => {
  // Local times: the refusals are about the day and the clock here.
  const at = (day: number, hour: number, minute = 0) => new Date(2026, 7, day, hour, minute).toISOString();

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 7, 20, 15, 0));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  /** What the Daylog of the local day of `iso` shows for Life Level. */
  async function daylogOn(iso: string) {
    const { hc, nc } = await snapshot();
    return daylogItems(await allHabits(), await allNegatives(), hc, nc, dayKeyOf(iso)).map((i) => i.title);
  }

  it("moves a Completion to the new moment: the Daylog shows it there and the level follows", async () => {
    const run = await habit("Run");
    for (let i = 0; i < 3; i++) await completeHabit(run, { occurredAt: at(20, 9) });
    const rawXp = async () => {
      const { hc, nc } = await snapshot();
      return computeProgression(await allHabits(), await allNegatives(), hc, nc, new Date()).habits[0]!.rawXp;
    };
    const xpBefore = await rawXp();
    const [first] = (await snapshot()).hc;

    await setCompletionWhen(first!.id, at(2, 8, 30));

    const after = await snapshot();
    expect(after.hc.find((c) => c.id === first!.id)?.occurredAt).toBe(at(2, 8, 30));
    expect(await daylogOn(at(2, 8))).toEqual(["Run"]);
    expect(await daylogOn(at(20, 9))).toEqual(["Run", "Run"]);
    // Eighteen idle days between the first Completion and the next now cost XP.
    expect(await rawXp()).toBeLessThan(xpBefore);
  });

  it("keeps the Habit a Negative hit", async () => {
    const run = await habit("Run");
    await habit("Read");
    const slip = await fixedNegative("Slip", "");
    await logNegative(slip, { occurredAt: at(20, 9) });
    const [hit] = (await snapshot()).nc;
    const random = vi.spyOn(Math, "random").mockReturnValue(hit!.affectedHabitId === run ? 0.99 : 0);

    await setCompletionWhen(hit!.id, at(19, 22));

    random.mockRestore();
    const [moved] = (await snapshot()).nc;
    expect(moved).toMatchObject({ id: hit!.id, occurredAt: at(19, 22), affectedHabitId: hit!.affectedHabitId, negativeId: slip });
  });

  it("keeps a change made to the row at the same moment", async () => {
    const run = await habit("Run");
    await completeHabit(run, { occurredAt: at(20, 9) });
    const [done] = (await snapshot()).hc;
    await Promise.all([setCompletionWhen(done!.id, at(19, 8)), patchDocument(done!.id, { note: "rain" })]);
    expect((await snapshot()).hc[0]).toMatchObject({ occurredAt: at(19, 8), note: "rain" });
  });

  it("refuses a row that is gone", async () => {
    await expect(setCompletionWhen("nope", at(19, 8))).rejects.toThrow("That Completion is gone");
  });

  it("refuses a day after today and a time later than now, keeping the stored moment", async () => {
    const run = await habit("Run");
    await completeHabit(run, { occurredAt: at(20, 9) });
    const [done] = (await snapshot()).hc;

    await expect(setCompletionWhen(done!.id, at(21, 8))).rejects.toThrow("A day still to come can't be picked.");
    await expect(setCompletionWhen(done!.id, at(20, 15, 1))).rejects.toThrow("A time still to come can't be picked.");
    await expect(setCompletionWhen(done!.id, "")).rejects.toThrow("That isn't a day and time.");
    expect((await snapshot()).hc[0]?.occurredAt).toBe(at(20, 9));

    await setCompletionWhen(done!.id, at(20, 15));
    expect((await snapshot()).hc[0]?.occurredAt).toBe(at(20, 15));
  });
});

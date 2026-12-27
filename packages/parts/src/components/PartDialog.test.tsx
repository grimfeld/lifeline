// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { documentsOf, documentsWhere, getDocument, putDocument } from "@lifeline/core";
import { PartDialog } from "./PartDialog";
import type { Part, PartsMedium } from "../domain";
import { createPartsKit, type PartsWork } from "../kit";
import { click, control, has, peekTests, settle, show, until } from "../testing";

/** A Part's day, picked in its dialog (ADR 0142): the real kit on the real store. */
const EPISODES: PartsMedium = { numbering: "restart", part: "Episode", parts: "episodes", group: "Season", groups: "seasons", verb: "Watched", act: "Watch" };
const POS = { group: 1, number: 2 };

const start = vi.fn(async () => {});
const kit = createPartsKit<PartsWork>({
  appId: "cinema",
  appTitle: "Cinema",
  partType: "cinema_part",
  groupType: "cinema_group",
  mediumOf: () => EPISODES,
  normalize: (w) => w,
  patchWork: async (w, patch) => void (await putDocument({ ...w, ...patch })),
  start,
  finish: async () => {},
  correctFinished: async () => {},
  href: () => "/cinema",
  order: 1,
});
peekTests([{ id: "cinema", title: "Cinema", color: "red", types: kit.typeDefs, screens: [], cards: [], commands: [] }]);

// Only the clock's reading is faked: the store and the helpers keep their real timers.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 2, 15, 12));
});
afterEach(() => {
  vi.useRealTimers();
  start.mockClear();
});

function Dialog({ work }: { work: PartsWork }) {
  const { parts } = kit.useWorkParts(work.id);
  return <PartDialog kit={kit} work={work} medium={EPISODES} pos={POS} parts={parts} onClose={() => {}} />;
}

async function series(fields: Partial<PartsWork> = {}): Promise<PartsWork> {
  return (await putDocument({ type: "series", title: "Dark", body: "", engagement: "IN_PROGRESS", partsTracked: true, size: 10, ...fields } as never)) as unknown as PartsWork;
}

const partsOf = (work: PartsWork) => documentsWhere<Part>("cinema_part", "work", work.id);
const picker = () => control(/^Read on another day/, "button");
const day = (iso: string) => document.querySelector<HTMLButtonElement>(`[data-day="${iso}"] button`)!;

it("changes the day of a Part read on its own day, keeping its Marks, title and Review", async () => {
  // Back to Not started by hand: correcting a day must not start it (ADR 0142).
  const work = await series({ engagement: "UNSTARTED" });
  await kit.patchPart(work, POS, { readOn: "2026-03-10", name: "Lies", liked: true, rating: 4, body: "Good." });
  await show(<Dialog work={work} />);
  await until(() => document.body.textContent!.includes("Watched on 2026-03-10"));

  await click(picker());
  await click(day("2026-03-05"));
  await until(() => document.body.textContent!.includes("Watched on 2026-03-05"));

  expect(await partsOf(work)).toMatchObject([{ readOn: "2026-03-05", name: "Lies", liked: true, rating: 4, body: "Good." }]);
  expect(await documentsOf("cinema_part")).toHaveLength(1);
  expect(start).not.toHaveBeenCalled();
  expect(has("Not watched", "button")).toBe(true);
});

it("marks an unread Part read on the picked day, which starts a work not yet started", async () => {
  const work = await series({ engagement: "UNSTARTED" });
  await show(<Dialog work={work} />);
  expect(has("Not watched", "button")).toBe(false);

  await click(picker());
  await click(day("2026-03-05"));
  await until(() => document.body.textContent!.includes("Watched on 2026-03-05"));

  expect(await partsOf(work)).toMatchObject([{ group: 1, number: 2, readOn: "2026-03-05" }]);
  expect(start).toHaveBeenCalledOnce();
});

it("offers no day still to come for a Part read on its own day", async () => {
  const work = await series();
  await kit.patchPart(work, POS, { readOn: "2026-03-10" });
  await show(<Dialog work={work} />);
  await until(() => document.body.textContent!.includes("Watched on 2026-03-10"));

  await click(picker());

  expect(day("2026-03-15").disabled).toBe(false);
  expect(day("2026-03-16").disabled).toBe(true);
});

it("gives a Part covered by Caught up to… a day of its own", async () => {
  const work = await series({ caughtUpGroup: 1, caughtUpPart: 5 } as Partial<PartsWork>);
  await show(<Dialog work={work} />);
  expect(document.body.textContent).toContain("Watched before Lifeline");
  expect(has("Not watched", "button")).toBe(false);

  await click(picker());
  expect(day("2026-03-16").disabled).toBe(true);
  await click(day("2026-03-05"));
  await settle(50);

  expect(await partsOf(work)).toMatchObject([{ group: 1, number: 2, readOn: "2026-03-05" }]);
  expect(await getDocument(work.id)).toMatchObject({ caughtUpPart: 5 });
});

it("refuses a Part's day still to come, whoever asks; the stored day stays (ADR 0142)", async () => {
  const work = await series();
  await kit.patchPart(work, POS, { readOn: "2026-03-10" });

  await expect(kit.patchPart(work, POS, { readOn: "2026-03-16" })).rejects.toThrow("A day still to come can't be picked.");
  await expect(kit.markRead(work, POS, "2026-03-16")).rejects.toThrow("A day still to come can't be picked.");
  expect(await partsOf(work)).toMatchObject([{ readOn: "2026-03-10" }]);
});

// @vitest-environment jsdom
import "fake-indexeddb/auto";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { toast, Toaster } from "@lifeline/ui";
import { GroupDialog, PartDialog } from "./PartDialog";
import { WorkPage } from "./WorkPage";
import type { Group, PartsMedium } from "../domain";
import type { PartsKit, PartsWork } from "../kit";
import { click, control, fill, has, peekTests, settle, show } from "../testing";

/** A Review saved from each place that holds one; the finish sheet's is in Stage.test.tsx. */
peekTests([]);

const EPISODES: PartsMedium = { numbering: "restart", part: "Episode", parts: "episodes", group: "Season", groups: "seasons", verb: "Watched", act: "Watch" };
const work = { id: "dark", type: "series", title: "Dark", size: 10, engagement: "IN_PROGRESS" } as PartsWork;
const season = { id: "s1", type: "season", title: "Dark · Season 1", work: "dark", number: 1, name: "", size: 10, firstPart: 0, liked: false, rating: 0 } as Group;

/** The App's write, whatever it is of: refused with `refusal`, else kept in the log. */
type Write = (patch: object) => Promise<void>;
const refused: Write = async () => {
  throw new Error("Save refused");
};
const kitOf = (write: Write) => ({ patchPart: (_w: PartsWork, _pos: unknown, p: object) => write(p), patchGroup: (_w: PartsWork, _n: number, p: object) => write(p) }) as unknown as PartsKit;

const places: [string, (write: Write) => ReactNode][] = [
  ["a Work page", (write) => <WorkPage work={work} onPatch={write} back={null} cover={null} fields={null} dates={[]} />],
  ["a Part's dialog", (write) => <PartDialog kit={kitOf(write)} work={work} medium={EPISODES} pos={{ group: 1, number: 2 }} parts={[]} onClose={() => {}} />],
  ["a Group's dialog", (write) => <GroupDialog kit={kitOf(write)} work={work} medium={EPISODES} number={1} groups={[season]} parts={[]} onClose={() => {}} />],
];

/** How often `text` is on screen: a toast says it. */
const said = (text: string) => document.body.textContent!.split(text).length - 1;

async function open(node: ReactNode) {
  toast.dismiss();
  await show(
    <>
      {node}
      <Toaster />
    </>,
  );
}

async function writeReview(text: string) {
  await click(control("Write", "button"));
  await fill("Your take", text);
  // Exactly the editor's own Save: a Group's dialog has another, for its size.
  await click(control("Your take").parentElement!.querySelector<HTMLElement>("button:last-child")!);
  await settle(50);
}

describe.each(places)("a Review on %s", (_place, draw) => {
  it("refused, says why, once, and keeps the text in the editor", async () => {
    await open(draw(refused));
    await writeReview("Time is a circle.");
    expect((control("Your take") as HTMLTextAreaElement).value).toBe("Time is a circle.");
    expect(said("Save refused")).toBe(1);
    expect(said("Review saved")).toBe(0);
  });

  it("saved, says so and closes the editor", async () => {
    const log: object[] = [];
    await open(draw(async (p) => void log.push(p)));
    await writeReview("Time is a circle.");
    expect(log).toEqual([{ body: "Time is a circle." }]);
    expect(said("Review saved")).toBe(1);
    expect(has("Your take")).toBe(false);
  });
});

it.each(places.slice(1))("a refused heart in %s still says why, once", async (_place, draw) => {
  await open(draw(refused));
  await click(control("Like", "button"));
  await settle(50);
  expect(said("Save refused")).toBe(1);
});

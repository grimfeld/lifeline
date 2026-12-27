// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { expect, it } from "vitest";
import { fill, has, peekNew, peekTests, pickDay, stored, until } from "@lifeline/parts/testing";
import { arcadeApp } from "../index";

/** The Arcade's Peek writes its own Fields (ADR 0085). */
peekTests([arcadeApp]);

it("a game's Year is edited in its Peek", async () => {
  const [id] = await peekNew({ type: "game", title: "Grim Fandango" });
  await fill("Year", "1998");
  expect(await stored(id!, "year")).toBe(1998);
});

it("a game's days are corrected in its Peek (ADR 0142): Acquired too, and Clear empties one", async () => {
  const [id] = await peekNew({ type: "game", title: "Grim Fandango", engagement: "DONE", acquisition: "OWNED", acquiredOn: "2026-11-20", finishedOn: "2026-11-21" });
  expect(has("Started, No date", "button")).toBe(true);
  await pickDay("Acquired", "2026-11-03");
  expect(await until(async () => (await stored(id!, "acquiredOn")) === "2026-11-03")).toBe(true);
  await pickDay("Finished", "");
  expect(await until(() => has("Finished, No date", "button"))).toBe(true);
  expect(await stored(id!, "finishedOn")).toBe("");
  expect(await stored(id!, "engagement")).toBe("DONE");
});

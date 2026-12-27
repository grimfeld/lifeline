// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { expect, it } from "vitest";
import { click, control, fill, has, peekNew, peekTests, pickDay, stored, until } from "@lifeline/parts/testing";
import { cinemaApp } from "../index";

/** The Cinema's Peeks write their own Fields (ADR 0085). */
peekTests([cinemaApp]);

it("a film's Reason is edited in its Peek, and it is liked there", async () => {
  const [id] = await peekNew({ type: "movie", title: "Heat" });
  await fill("Reason", "A friend swore by it");
  expect(await stored(id!, "reason")).toBe("A friend swore by it");
  await click(control("Like", "button"));
  expect(await stored(id!, "liked")).toBe(true);
});

it("a Playlist is ranked from its Peek", async () => {
  const [id] = await peekNew({ type: "cinema_playlist", title: "Heists", workIds: [], ranked: false });
  await click(control("Ranked", "checkbox"));
  expect(await stored(id!, "ranked")).toBe(true);
});

it("a film's days are corrected in its Peek: a refusal shows under the field, Clear empties (ADR 0142)", async () => {
  const [id] = await peekNew({ type: "movie", title: "Heat", engagement: "DONE", addedOn: "2026-11-01", startedOn: "2026-11-10", finishedOn: "2026-11-20" });
  await pickDay("Finished", "2026-11-12");
  expect(await until(async () => (await stored(id!, "finishedOn")) === "2026-11-12")).toBe(true);
  await pickDay("Finished", "2026-11-05");
  expect(await until(() => document.body.textContent!.includes("Finished can't be before Started"))).toBe(true);
  expect(await stored(id!, "finishedOn")).toBe("2026-11-12");
  await pickDay("Finished", "");
  expect(await until(() => has("Finished, No date", "button"))).toBe(true);
  expect(await stored(id!, "finishedOn")).toBe("");
  expect(await stored(id!, "engagement")).toBe("DONE");
});

it("a film's Peek shows only the days that apply: a series in progress has Started, and no Finished", async () => {
  await peekNew({ type: "series", title: "Severance", engagement: "IN_PROGRESS" });
  expect(has("Started, No date", "button")).toBe(true);
  expect([/^Finished, /, /^Acquired, /].filter((name) => has(name, "button"))).toEqual([]);
});

// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { expect, it } from "vitest";
import { fill, peekNew, peekTests, pickDay, stored, until } from "@lifeline/parts/testing";
import { discothequeApp } from "../index";

/** The Discotheque's Peeks write their own Fields (ADR 0085). */
peekTests([discothequeApp]);

it("an album's Artist is edited in its Peek", async () => {
  const [id] = await peekNew({ type: "music", title: "Pastel Blues" });
  await fill("Artist", "Nina Simone");
  expect(await stored(id!, "creator")).toBe("Nina Simone");
});

it("an album's Started is corrected in its Peek, and a day after its Finished is refused there (ADR 0142)", async () => {
  const [id] = await peekNew({ type: "music", title: "Pastel Blues", engagement: "DONE", startedOn: "2026-11-10", finishedOn: "2026-11-20" });
  await pickDay("Started", "2026-11-25");
  expect(await until(() => document.body.textContent!.includes("Started can't be after Finished"))).toBe(true);
  expect(await stored(id!, "startedOn")).toBe("2026-11-10");
  await pickDay("Started", "2026-11-12");
  expect(await until(async () => (await stored(id!, "startedOn")) === "2026-11-12")).toBe(true);
});

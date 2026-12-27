// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { expect, it } from "vitest";
import { fill, has, peekNew, peekTests, pickDay, stored, until } from "@lifeline/parts/testing";
import { libraryApp } from "../index";

/** The Library's Peeks write their own Fields (ADR 0085); a book's Shelf moves are an e2e case (peek-culture.spec.ts). */
peekTests([libraryApp]);

it("an Author's dates are edited in its Peek", async () => {
  const [id] = await peekNew({ type: "author", title: "Ursula K. Le Guin" });
  await fill("Born", "1929");
  expect(await stored(id!, "born")).toBe("1929");
});

it("a book's Acquired, Started and Finished are corrected in its Peek (ADR 0142); Added and Slotted get no control", async () => {
  const [id] = await peekNew({ type: "book", title: "Dune", engagement: "DONE", acquisition: "OWNED", addedOn: "2026-11-01", slottedOn: "2026-11-02", acquiredOn: "2026-11-20", startedOn: "2026-11-10" });
  expect([/^Added, /, /^Slotted, /].filter((name) => has(name, "button"))).toEqual([]);
  expect(has("Finished, No date", "button")).toBe(true);
  await pickDay("Acquired", "2026-11-03");
  expect(await until(async () => (await stored(id!, "acquiredOn")) === "2026-11-03")).toBe(true);
  expect(await stored(id!, "acquisition")).toBe("OWNED");
});

it("a book only wanted and never started shows no days in its Peek", async () => {
  await peekNew({ type: "book", title: "Dune", engagement: "UNSTARTED", acquisition: "WANTED" });
  expect([/^Acquired, /, /^Started, /, /^Finished, /].filter((name) => has(name, "button"))).toEqual([]);
});

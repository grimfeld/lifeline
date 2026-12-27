// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { expect, it } from "vitest";
import { putDocument } from "@lifeline/core";
import { daylogLinks, peekTests } from "@lifeline/parts/testing";
import { libraryApp } from "./index";
import { libraryDaylog } from "./daylog";

peekTests([libraryApp]);

const DAY = "2026-03-10";

it("a work's line and its Parts line in the Daylog open that work's page", async () => {
  const { id } = await putDocument({ type: "book", title: "Stamped", body: "", startedOn: DAY, addedOn: "2026-01-01" });
  const run = await putDocument({ type: "book", title: "Run", body: "", addedOn: "2026-01-01" });
  await putDocument({ type: "library_part", title: "", body: "", work: run.id, number: 1, readOn: DAY });
  expect(await daylogLinks(libraryDaylog, DAY, 2)).toEqual([`/app/library/works/${id}`, `/app/library/works/${run.id}`].sort());
});

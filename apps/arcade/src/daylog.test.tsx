// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { expect, it } from "vitest";
import { putDocument } from "@lifeline/core";
import { daylogLinks, peekTests } from "@lifeline/parts/testing";
import { arcadeApp } from "./index";
import { arcadeDaylog } from "./daylog";

peekTests([arcadeApp]);

const DAY = "2026-03-10";

it("a work's line in the Daylog opens that work's page", async () => {
  const { id } = await putDocument({ type: "game", title: "Stamped", body: "", startedOn: DAY, addedOn: "2026-01-01" });
  expect(await daylogLinks(arcadeDaylog, DAY, 1)).toEqual([`/app/arcade/works/${id}`]);
});

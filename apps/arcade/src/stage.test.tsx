// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { expect, it } from "vitest";
import { getDocument, putDocument, type Document } from "@lifeline/core";
import { Stage } from "@lifeline/parts";
import { click, control, has, peekTests, settle, show } from "@lifeline/parts/testing";
import { arcadeApp } from "./index";
import { useArcadeStage } from "./stage";

/** The Arcade hands its games in progress to Culture's stage (ADR 0140): a game has no Parts, so its main button finishes it. */
peekTests([arcadeApp]);

function OnStage() {
  return <Stage works={useArcadeStage()} />;
}

it("a game's main button finishes it, and it is named in the strip", async () => {
  const { id } = await putDocument({ type: "game", title: "Hades", body: "", creator: "Supergiant Games", engagement: "IN_PROGRESS", acquisition: "OWNED", startedOn: "2026-11-01", addedOn: "2026-01-01" });
  await show(<OnStage />);
  for (let i = 0; i < 100 && !has("Finish", "button"); i++) await settle(10);
  expect(control("Hades, playing", "button").getAttribute("aria-pressed")).toBe("true");
  expect(document.body.textContent).toContain("Supergiant Games");
  await click(control("Finish", "button"));
  for (let i = 0; i < 50 && (await getDocument<{ engagement: string } & Document>(id))?.engagement !== "DONE"; i++) await settle(10);
  expect((await getDocument<{ engagement: string } & Document>(id))?.engagement).toBe("DONE");
});

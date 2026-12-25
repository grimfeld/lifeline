// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { act } from "react";
import { expect, it } from "vitest";
import { getDocument, putDocument, type Document } from "@lifeline/core";
import { HandheldPlayer, Stage } from "@lifeline/parts";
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

/** The stage as Culture draws it, with the handheld for games. */
function HandheldOnStage() {
  return <Stage works={useArcadeStage()} players={{ game: HandheldPlayer }} />;
}

it("a game is a handheld with its cover on the screen, or its titled tile, and no Parts", async () => {
  await putDocument({ type: "game", title: "Hades", body: "", creator: "Supergiant Games", engagement: "IN_PROGRESS", acquisition: "OWNED", startedOn: "2026-11-01", addedOn: "2026-01-01", coverUrl: "" });
  await show(<HandheldOnStage />);
  for (let i = 0; i < 100 && !has("Finish", "button"); i++) await settle(10);
  const handheld = document.querySelector('[data-player="handheld"]');
  expect(handheld?.getAttribute("aria-hidden")).toBe("true");
  expect(handheld?.textContent).toBe("Hades");
  expect(handheld?.querySelector("button")).toBeNull();
});

it("the handheld's screen shows the game's cover, and its titled tile when it fails to load", async () => {
  await putDocument({ type: "game", title: "Hades", body: "", creator: "Supergiant Games", engagement: "IN_PROGRESS", acquisition: "OWNED", startedOn: "2026-11-01", addedOn: "2026-01-01", coverUrl: "https://example.test/hades.jpg" });
  await show(<HandheldOnStage />);
  for (let i = 0; i < 100 && !has("Finish", "button"); i++) await settle(10);
  const handheld = document.querySelector('[data-player="handheld"]')!;
  const cover = handheld.querySelector("img")!;
  expect(cover.getAttribute("src")).toBe("https://example.test/hades.jpg");
  act(() => void cover.dispatchEvent(new Event("error")));
  expect(handheld.querySelector("img")).toBeNull();
  expect(handheld.textContent).toBe("Hades");
});

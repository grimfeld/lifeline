// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { act } from "react";
import { expect, it } from "vitest";
import { toast, Toaster } from "@lifeline/ui";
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

it("finishing a game from the stage shows no sheet, and the toast's Undo brings it back to Playing", async () => {
  type Stored = { engagement: string; startedOn: string; finishedOn: string } & Document;
  const storedAs = async (id: string, engagement: string) => {
    for (let i = 0; i < 50 && (await getDocument<Stored>(id))?.engagement !== engagement; i++) await settle(10);
    return (await getDocument<Stored>(id))!;
  };
  const { id } = await putDocument({ type: "game", title: "Celeste", body: "", engagement: "IN_PROGRESS", acquisition: "OWNED", startedOn: "2026-11-01", addedOn: "2026-01-01" });
  // The test above left its own toast in the queue, which a Toaster mounted now would show.
  toast.dismiss();
  await show(
    <>
      <OnStage />
      <Toaster />
    </>,
  );
  for (let i = 0; i < 100 && !has("Finish", "button"); i++) await settle(10);
  await click(control("Finish", "button"));
  expect((await storedAs(id, "DONE")).engagement).toBe("DONE");
  for (let i = 0; i < 50 && !has("Undo", "button"); i++) await settle(10);
  expect(document.querySelector('[role="dialog"]')).toBeNull();
  // The stage's toast keeps Undo alone: no Another day (ADR 0142).
  expect(has("Another day", "button")).toBe(false);
  await click(control("Undo", "button"));
  const back = await storedAs(id, "IN_PROGRESS");
  expect([back.engagement, back.startedOn, back.finishedOn]).toEqual(["IN_PROGRESS", "2026-11-01", ""]);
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

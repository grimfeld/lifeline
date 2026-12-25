// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { expect, it } from "vitest";
import { Route, Routes } from "react-router";
import { putDocument, todayStr } from "@lifeline/core";
import { Stage } from "@lifeline/parts";
import { click, control, has, peekTests, settle, show } from "@lifeline/parts/testing";
import { museumApp } from "./index";
import { useMuseumStage } from "./stage";
import { dailyPick, hungArtworks } from "./domain/rules";
import type { Artwork, Exhibition, Room } from "./domain/types";

/** The Museum hands today's artwork to Culture's stage (ADR 0140): the On display Card's pick, opening its Exhibition. */
peekTests([museumApp]);

function MuseumOnStage() {
  const artwork = useMuseumStage();
  return artwork === undefined ? null : <Stage works={[]} artwork={artwork} />;
}

function Now() {
  return (
    <Routes>
      <Route path="/" element={<MuseumOnStage />} />
      <Route path="/app/museum/e/:id" element={<p>The exhibition’s page</p>} />
    </Routes>
  );
}

async function until(ok: () => boolean) {
  for (let i = 0; i < 100 && !ok(); i++) await settle(10);
}

it("today's artwork is the On display pick, and its main button opens its Exhibition", async () => {
  const artist = await putDocument({ type: "artist", title: "Gustav Klimt", body: "" });
  const arts = await Promise.all(["The Kiss", "Judith", "Danaë", "Adele"].map((title) => putDocument({ type: "painting", title, body: "", artistId: artist.id, year: "1908", imageUrl: "" })));
  const show1 = await putDocument({ type: "exhibition", title: "Vienna 1900", body: "", state: "HANGING", hungOn: "2026-12-01", archivedOn: "" });
  const room = await putDocument({ type: "room", title: "Gold", body: "", exhibitionId: show1.id, order: 1, artworkIds: arts.map((a) => a.id) });
  const pick = dailyPick(hungArtworks([show1 as Exhibition], [room as Room], arts as Artwork[]), todayStr())!;

  await show(<Now />);
  await until(() => !!document.querySelector("h2"));
  expect(document.querySelector("h2")?.textContent).toBe(pick.artwork.title);
  expect(document.body.textContent).toContain("Gustav Klimt · 1908");
  expect(document.body.textContent).toContain("Vienna 1900 · Gold");
  await click(control("Walk the exhibition", "button"));
  expect(document.body.textContent).toContain("The exhibition’s page");
});

it("with nothing hanging there is no artwork", async () => {
  await putDocument({ type: "exhibition", title: "In the works", body: "", state: "PREP", hungOn: "", archivedOn: "" });
  await show(<Now />);
  await until(() => !!document.querySelector("h2"));
  expect(document.querySelector("h2")?.textContent).toBe("Nothing in progress");
  expect(has(/on display today/, "button")).toBe(false);
});

it("today's artwork hangs in a frame on a wall, its titled tile there when it has no image", async () => {
  const art = await putDocument({ type: "painting", title: "The Kiss", body: "", artistId: "", year: "1908", imageUrl: "" });
  const hung = await putDocument({ type: "exhibition", title: "Vienna 1900", body: "", state: "HANGING", hungOn: "2026-12-01", archivedOn: "" });
  await putDocument({ type: "room", title: "Gold", body: "", exhibitionId: hung.id, order: 1, artworkIds: [art.id] });
  await show(<Now />);
  await until(() => !!document.querySelector("h2"));
  const frame = document.querySelector('[data-player="frame"]');
  expect(frame?.getAttribute("aria-hidden")).toBe("true");
  expect(frame?.textContent).toBe("The Kiss");
});

// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { expect, it, vi } from "vitest";
import { WorkPage } from "./WorkPage";
import type { StageEntry } from "./Stage";
import { click, control, has, peekTests, show } from "../testing";

/** A Work page in progress shows its medium's Player in place of the cover, with the main button under it (ADR 0140). */
peekTests([]);

const game = (fields: Partial<StageEntry> = {}): StageEntry => ({
  id: "hades",
  appId: "arcade",
  type: "game",
  title: "Hades",
  maker: "Supergiant",
  year: 2020,
  startedOn: "2026-12-01",
  coverUrl: "",
  cover: "portrait",
  doing: "Playing",
  finishVerb: "Beat it",
  run: null,
  readNext: async () => {},
  finish: () => {},
  menu: (trigger) => trigger,
  ...fields,
});

function Page({ player }: { player?: StageEntry | null }) {
  return (
    <WorkPage
      work={{ id: "hades", title: "Hades" }}
      onPatch={() => {}}
      back={null}
      cover={<div data-testid="cover" />}
      fields={null}
      dates={[]}
      player={player}
    />
  );
}

it("shows the plain cover when no player is handed in (a work to read, done or dropped)", async () => {
  await show(<Page player={null} />);
  expect(document.querySelector('[data-testid="cover"]')).not.toBeNull();
  expect(document.querySelector('[data-player="handheld"]')).toBeNull();
  expect(has("Beat it", "button")).toBe(false);
});

it("shows the work's Player in place of the cover, with the main button under it", async () => {
  const finish = vi.fn();
  await show(<Page player={game({ finish })} />);
  expect(document.querySelector('[data-testid="cover"]')).toBeNull();
  expect(document.querySelector('[data-player="handheld"]')).not.toBeNull();
  await click(control("Beat it", "button"));
  expect(finish).toHaveBeenCalledOnce();
});

it("a medium without a Player of its own shows its plain cover art, with the main button", async () => {
  await show(<Page player={game({ type: "podcast" })} />);
  expect(document.querySelector('[data-testid="cover"]')).toBeNull();
  expect(has("Beat it", "button")).toBe(true);
});

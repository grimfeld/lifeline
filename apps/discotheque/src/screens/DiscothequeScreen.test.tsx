// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { putDocument } from "@lifeline/core";
import { click, control, fill, has, peekTests, show, until } from "@lifeline/parts/testing";
import { discothequeApp } from "../index";
import { DiscothequeScreen } from "./DiscothequeScreen";

/** The Discotheque's Playlists stand in a row on its page (#811). */
peekTests([discothequeApp]);

const row = () => document.querySelector('section[aria-label="Playlists"]');
const gallery = () => document.querySelector("[data-work-tile]");

async function seed() {
  const work = await putDocument({ type: "music", title: "Heat", body: "", engagement: "UNSTARTED" });
  await putDocument({ type: "discotheque_playlist", title: "Rainy Sunday", body: "For the sofa.", ranked: false, workIds: [work.id] });
  await show(<DiscothequeScreen />);
  expect(await until(() => has("Open the playlist Rainy Sunday", "button"))).toBe(true);
}

describe("DiscothequeScreen playlists", () => {
  it("stand on the page above the Gallery, with no tabs", async () => {
    await seed();
    expect(gallery()).not.toBeNull();
    expect(row()!.compareDocumentPosition(gallery()!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(has(/^(Gallery|Playlists)/, "tab")).toBe(false);
  });

  it("are hidden while a search is set", async () => {
    await seed();
    await fill("Search albums", "heat");
    expect(row()).toBeNull();
    await fill("Search albums", "");
    expect(row()).not.toBeNull();
  });

  it("are hidden while a shelf is set", async () => {
    await seed();
    await click(control(/^To listen/, "radio"));
    expect(row()).toBeNull();
    await click(control(/^All/, "radio"));
    expect(row()).not.toBeNull();
  });

  it("one opens in place of the page, and Back returns to it", async () => {
    await seed();
    await click(control("Open the playlist Rainy Sunday", "button"));
    expect(row()).toBeNull();
    expect(gallery()).toBeNull();
    expect(document.body.textContent).toContain("For the sofa.");
    expect(has("Move up", "button")).toBe(true);
    await click(control("All playlists", "button"));
    expect(row()).not.toBeNull();
    expect(gallery()).not.toBeNull();
  });

  it("a new one is made from the row, and opens", async () => {
    await show(<DiscothequeScreen />);
    await click(control("New playlist", "button"));
    await fill("Name", "Heists");
    await click(control("Create", "button"));
    expect(await until(() => has("All playlists", "button"))).toBe(true);
    expect(document.body.textContent).toContain("Heists");
  });
});

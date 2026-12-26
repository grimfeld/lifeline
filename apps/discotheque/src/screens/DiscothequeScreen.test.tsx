// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { getDocument, putDocument } from "@lifeline/core";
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

  it("stand by title, their coverless drawings left untitled", async () => {
    await seed();
    await putDocument({ type: "discotheque_playlist", title: "Autumn", body: "", ranked: false, workIds: [] });
    await show(<DiscothequeScreen />);
    const cards = () => [...row()!.querySelectorAll("[data-playlist]")].map((c) => c.getAttribute("data-playlist"));
    expect(await until(() => cards().length === 2)).toBe(true);
    expect(cards()).toEqual(["Autumn", "Rainy Sunday"]);
    const drawings = [...row()!.querySelectorAll("[data-drawn-sleeve]")];
    expect(drawings.map((d) => d.textContent)).toEqual(["", ""]);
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
    await click(control("Back", "button"));
    expect(row()).not.toBeNull();
    expect(gallery()).not.toBeNull();
  });

  it("a new one is made from the row, and opens", async () => {
    await show(<DiscothequeScreen />);
    await click(control("New playlist", "button"));
    await fill("Name", "Heists");
    await click(control("Create", "button"));
    expect(await until(() => has("Back", "button"))).toBe(true);
    expect(document.body.textContent).toContain("Heists");
  });
});

/** An opened playlist draws its works as their objects, moved and removed from its page (#812). */
describe("DiscothequeScreen opened playlist", () => {
  const order = () => [...document.querySelectorAll("ol > li")].map((li) => li.getAttribute("data-playlist-work"));
  const nth = (name: string, i: number) => [...document.querySelectorAll<HTMLButtonElement>(`button[aria-label="${name}"]`)][i]!;

  async function open(ranked: boolean) {
    const ids: string[] = [];
    for (const title of ["Alien", "Brazil", "Cube"]) ids.push((await putDocument({ type: "music", title, body: "", creator: `Maker of ${title}`, year: 1999, rating: 4, liked: true, addedOn: "2026-01-01", engagement: "UNSTARTED" })).id);
    const playlist = await putDocument({ type: "discotheque_playlist", title: "Rainy Sunday", body: "For the sofa.", ranked, workIds: ids });
    await show(<DiscothequeScreen />);
    expect(await until(() => has("Open the playlist Rainy Sunday", "button"))).toBe(true);
    await click(control("Open the playlist Rainy Sunday", "button"));
    const workIds = async () => (await getDocument(playlist.id))!.workIds as string[];
    return { ids, workIds };
  }

  it("has Back, its title as the heading and its works as objects, numbered when ranked", async () => {
    await open(true);
    expect(document.querySelector("h1")!.textContent).toBe("Rainy Sunday");
    expect(control("Back", "button").textContent?.trim()).toBe("Back");
    expect(document.querySelectorAll("ol [data-drawn-sleeve]")).toHaveLength(3);
    const first = document.querySelector("ol > li")!.textContent!;
    expect([...document.querySelectorAll("ol [data-rank]")].map((n) => n.textContent)).toEqual(["1", "2", "3"]);
    expect(first).toContain("Maker of Alien · 1999");
    expect(document.querySelector('ol > li [aria-label="Liked"]')).not.toBeNull();
    expect(control("Playlist actions", "button")).toBeTruthy();
  });

  it("moves a work up and down and removes it, patching the playlist", async () => {
    const { ids: [a, b, c], workIds } = await open(false);
    expect(order()).toEqual(["Alien", "Brazil", "Cube"]);
    expect(document.querySelector("ol [data-rank]")).toBeNull();
    expect([0, 1, 2].map((i) => nth("Move up", i).disabled)).toEqual([true, false, false]);
    expect([0, 1, 2].map((i) => nth("Move down", i).disabled)).toEqual([false, false, true]);

    await click(nth("Move down", 0));
    expect(await until(() => order()[0] === "Brazil")).toBe(true);
    expect(await workIds()).toEqual([b, a, c]);

    await click(nth("Move up", 2));
    expect(await until(() => order()[1] === "Cube")).toBe(true);
    expect(await workIds()).toEqual([b, c, a]);

    await click(nth("Remove", 1));
    expect(await until(() => order().length === 2)).toBe(true);
    expect(await workIds()).toEqual([b, a]);
  });

  it("is renamed from its menu, without making a second playlist", async () => {
    await open(false);
    await click(control("Playlist actions", "button"));
    await click(control("Edit", "menuitem"));
    await fill("Name", "Stormy Monday");
    await click(control("Save", "button"));
    expect(await until(() => document.querySelector("h1")!.textContent === "Stormy Monday")).toBe(true);
    await click(control("Back", "button"));
    expect([...document.querySelectorAll("[data-playlist]")].map((c) => c.getAttribute("data-playlist"))).toEqual(["Stormy Monday"]);
  });

  it("is deleted from its menu, back to the row without it", async () => {
    await open(false);
    await click(control("Playlist actions", "button"));
    await click(control("Delete playlist", "menuitem"));
    expect(await until(() => row() !== null && !has("Open the playlist Rainy Sunday", "button"))).toBe(true);
    expect(has("New playlist", "button")).toBe(true);
  });

  it("keeps an empty message once its last work is removed", async () => {
    await open(false);
    for (let left = 2; left >= 0; left--) {
      await click(nth("Remove", 0));
      expect(await until(() => order().length === left)).toBe(true);
    }
    expect(document.body.textContent).toContain("Nothing here yet");
  });
});

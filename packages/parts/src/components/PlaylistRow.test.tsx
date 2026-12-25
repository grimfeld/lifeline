// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { PlaylistRow, type PlaylistCard } from "./PlaylistRow";
import { click, control, has, show } from "../testing";

/** The Playlists row of the Cinema's and the Discotheque's pages (#811). */

const work = (title: string) => ({ id: title, title, coverUrl: "" });
const playlist = (title: string, over: Partial<PlaylistCard> = {}): PlaylistCard => ({ id: title, title, blurb: "", ranked: false, works: [], ...over });
const object = (w: { title: string }) => <span data-object>{w.title}</span>;

const row = () => document.querySelector<HTMLElement>('section[aria-label="Playlists"]')!;
const cards = () => [...row().querySelectorAll<HTMLElement>("[data-playlist]")];
/** What a screen reader reads after a card's name. */
const described = (el: HTMLElement) => document.getElementById(el.getAttribute("aria-describedby")!)!.textContent;

describe("PlaylistRow", () => {
  it("keeps the playlists in the order given, New playlist after them, in a row that scrolls by itself", async () => {
    await show(<PlaylistRow playlists={[playlist("Winter"), playlist("Autumn")]} object={object} onOpen={() => {}} onNew={() => {}} />);
    expect(cards().map((c) => c.dataset.playlist)).toEqual(["Winter", "Autumn"]);
    const scroller = row().querySelector("[data-scroll-x]")!;
    expect([...scroller.querySelectorAll("button")].map((b) => b.getAttribute("aria-label") ?? b.textContent!.trim())).toEqual(["Open the playlist Winter", "Open the playlist Autumn", "New playlist"]);
  });

  it("a playlist shows up to four covers, its title, its number of works, ranked, and its blurb's first line", async () => {
    const works = ["One", "Two", "Three", "Four", "Five"].map(work);
    await show(<PlaylistRow playlists={[playlist("Rainy", { works, ranked: true, blurb: "Quiet ones.\nFor the sofa." })]} object={object} onOpen={() => {}} onNew={() => {}} />);
    const [card] = cards();
    expect([...card!.querySelectorAll("[data-object]")].map((o) => o.textContent)).toEqual(["One", "Two", "Three", "Four"]);
    expect(card!.textContent).toContain("Rainy");
    expect(described(card!)).toContain("5 works · ranked");
    expect(described(card!)).toContain("Quiet ones.");
    expect(described(card!)).not.toContain("For the sofa.");
  });

  it("says one work in the singular, and nothing about rank or blurb when there is neither", async () => {
    await show(<PlaylistRow playlists={[playlist("Solo", { works: [work("One")] })]} object={object} onOpen={() => {}} onNew={() => {}} />);
    expect(described(cards()[0]!)).toBe("1 work");
  });

  it("is there with no playlists, offering a new one; a playlist is opened and a new one asked for by pressing", async () => {
    const onOpen = vi.fn();
    const onNew = vi.fn();
    await show(<PlaylistRow playlists={[]} object={object} onOpen={onOpen} onNew={onNew} />);
    expect(cards()).toHaveLength(0);
    await click(control("New playlist", "button"));
    expect(onNew).toHaveBeenCalledOnce();
    await show(<PlaylistRow playlists={[playlist("Solo")]} object={object} onOpen={onOpen} onNew={onNew} />);
    expect(has("New playlist", "button")).toBe(true);
    await click(control("Open the playlist Solo", "button"));
    expect(onOpen).toHaveBeenCalledWith("Solo");
  });
});

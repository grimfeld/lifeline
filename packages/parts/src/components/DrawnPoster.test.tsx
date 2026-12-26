// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { act } from "react";
import { DrawnPoster } from "./DrawnPoster";
import { DrawnSleeve } from "./DrawnSleeve";
import { show } from "../testing";

/** The Cinema's lit poster and the Discotheque's sleeve (#809): the real cover on its object, or a dashed outline with the title. */

const poster = () => document.querySelector<HTMLElement>("[data-drawn-poster]")!;
const sleeve = () => document.querySelector<HTMLElement>("[data-drawn-sleeve]")!;

describe("DrawnPoster", () => {
  it("draws the real cover in its frame, hidden from screen readers", async () => {
    await show(<DrawnPoster title="Stalker" coverUrl="https://covers.example/stalker.jpg" />);
    expect(poster().getAttribute("aria-hidden")).toBe("true");
    expect(poster().querySelector("img")?.getAttribute("src")).toBe("https://covers.example/stalker.jpg");
    expect(poster().dataset.cover).toBe("shown");
  });

  it("with no cover, or one that fails to load, the dashed outline with its title", async () => {
    await show(<DrawnPoster title="Stalker" coverUrl="" />);
    expect(poster().dataset.cover).toBe("outline");
    expect(poster().textContent).toContain("Stalker");
    await show(<DrawnPoster title="Solaris" coverUrl="https://covers.example/gone.jpg" />);
    act(() => {
      poster().querySelector("img")!.dispatchEvent(new Event("error"));
    });
    expect(poster().querySelector("img")).toBeNull();
    expect(poster().dataset.cover).toBe("outline");
    expect(poster().textContent).toContain("Solaris");
  });

  it("a strip shows how far I am: one stretch per Season, each as long as it is and filled as far as watched", async () => {
    await show(<DrawnPoster title="Derry Girls" coverUrl="" strip={[{ size: 6, read: 6 }, { size: 6, read: 3 }]} />);
    const stretches = [...poster().querySelectorAll<HTMLElement>("[data-strip] > span")];
    expect(stretches.map((s) => s.style.flexGrow)).toEqual(["6", "6"]);
    expect(stretches.map((s) => s.querySelector<HTMLElement>("i")!.style.width)).toEqual(["100%", "50%"]);
  });

  it("untitled (a small drawing), the outline is opaque and carries no title", async () => {
    await show(<DrawnPoster title="Stalker" coverUrl="" untitled />);
    expect(poster().dataset.cover).toBe("outline");
    expect(poster().textContent).toBe("");
    expect(poster().querySelector(".border-dashed")!.classList).toContain("bg-background");
  });

  it("no strip without one", async () => {
    await show(<DrawnPoster title="Stalker" coverUrl="" strip={[]} />);
    expect(poster().querySelector("[data-strip]")).toBeNull();
  });
});

describe("DrawnSleeve", () => {
  it("draws the real cover on a sleeve with its record showing, hidden from screen readers", async () => {
    await show(<DrawnSleeve title="Blue" coverUrl="https://covers.example/blue.jpg" />);
    expect(sleeve().getAttribute("aria-hidden")).toBe("true");
    expect(sleeve().querySelector("img")?.getAttribute("src")).toBe("https://covers.example/blue.jpg");
    expect(sleeve().querySelector("[data-record]")).not.toBeNull();
    expect(sleeve().dataset.record).toBe("in");
  });

  it("in progress, the record stands further out", async () => {
    await show(<DrawnSleeve title="Blue" coverUrl="" out />);
    expect(sleeve().dataset.record).toBe("out");
  });

  it("with no cover, or one that fails to load, the dashed outline with its title", async () => {
    await show(<DrawnSleeve title="Blue" coverUrl="https://covers.example/gone.jpg" />);
    act(() => {
      sleeve().querySelector("img")!.dispatchEvent(new Event("error"));
    });
    expect(sleeve().dataset.cover).toBe("outline");
    expect(sleeve().textContent).toContain("Blue");
  });

  it("untitled, the outline carries no title", async () => {
    await show(<DrawnSleeve title="Blue" coverUrl="" untitled />);
    expect(sleeve().dataset.cover).toBe("outline");
    expect(sleeve().textContent).toBe("");
  });
});

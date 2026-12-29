// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router";
import { formatHuman, type LinkIndex } from "@lifeline/core";

// The picked Day is read through the editor's reading mode; what it draws is the editor's own business.
vi.mock("@lifeline/editor", () => ({
  MarkdownView: ({ body }: { body: string }) => <div data-testid="reading">{body}</div>,
}));

// The Mood's day marks, as the Mood App gives them through the Daylog Contract; each call's stretch is kept.
const marks = vi.hoisted(() => ({ map: new Map<string, { appId: string; label: string; color?: string }>(), asked: [] as [string, string][] }));
vi.mock("@lifeline/core", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@lifeline/core")>()),
  useDayMarks: (from: string, to: string) => {
    marks.asked.push([from, to]);
    return marks.map;
  },
}));

import { MonthScreen } from "./MonthScreen";
import { DAILY_TEMPLATE, type Note } from "../domain/types";
import { writtenDates } from "../domain/written";
import { periodLabel } from "../domain/periods";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
// The desk: Open page is its desk size.
window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;

let root: Root | null = null;
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = "";
  marks.map = new Map();
  marks.asked = [];
});

const TODAY = "2001-02-20";
const index = { byId: new Map() } as unknown as LinkIndex;
const note = (title: string, body: string) => ({ id: title, type: "daily", title, body }) as Note;

function render(dailies: Note[], date: string, opts: { loaded?: boolean; reviews?: Note[] } = {}) {
  const go = vi.fn();
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() =>
    root!.render(
      <MemoryRouter>
        <MonthScreen dailies={dailies} reviews={opts.reviews ?? []} written={writtenDates(dailies)} date={date} today={TODAY} loaded={opts.loaded ?? true} index={index} go={go} />
      </MemoryRouter>,
    ),
  );
  return { host, go };
}

const day = (host: HTMLElement, date: string) => host.querySelector<HTMLButtonElement>(`button[data-date='${date}']`)!;
const button = (host: HTMLElement, name: RegExp) => [...host.querySelectorAll("button")].find((b) => name.test(b.textContent ?? ""))!;

describe("Month", () => {
  it("shows the open Day's month as weeks, each day named by its date and whether it is written", () => {
    const { host } = render([note("2001-02-13", "Lunch by the river."), note("2001-02-14", DAILY_TEMPLATE)], "2001-02-14");
    expect([...host.querySelectorAll("[data-week]")].map((w) => w.getAttribute("data-week"))).toEqual(["2001-W05", "2001-W06", "2001-W07", "2001-W08", "2001-W09"]);
    expect(host.querySelectorAll("button[data-date]")).toHaveLength(28);
    expect(day(host, "2001-02-13").getAttribute("aria-label")).toBe(`${formatHuman("2001-02-13")}, written`);
    // A Day holding only its Template is not written.
    expect(day(host, "2001-02-14").getAttribute("aria-label")).toBe(`${formatHuman("2001-02-14")}, not written`);
  });

  it("shows a written day's opening words, and none for one holding only its Template", () => {
    const { host } = render([note("2001-02-13", "## Morning\n\nLunch by the river."), note("2001-02-12", DAILY_TEMPLATE)], "2001-02-14");
    expect(day(host, "2001-02-13").textContent).toContain("Lunch by the river.");
    expect(day(host, "2001-02-12").textContent).toBe("12");
  });

  it("reads the Mood once for the month, and shows it by its face as well as its colour", () => {
    marks.map = new Map([["2001-02-13", { appId: "mood", label: "🙂 Good", color: "red" }], ["2001-02-12", { appId: "mood", label: "Mood" }], ["2001-02-11", { appId: "workout", label: "💪 Legs", color: "blue" }]]);
    const { host } = render([note("2001-02-13", "Lunch.")], "2001-02-14");
    expect(marks.asked.every(([from, to]) => from === "2001-02-01" && to === "2001-02-28")).toBe(true);
    expect(day(host, "2001-02-13").getAttribute("aria-label")).toBe(`${formatHuman("2001-02-13")}, written, Mood: Good`);
    expect(day(host, "2001-02-13").querySelector("[data-mood]")?.textContent).toBe("🙂");
    // A date the Mood holds nothing for has no Mood.
    expect(day(host, "2001-02-12").getAttribute("aria-label")).toBe(`${formatHuman("2001-02-12")}, not written`);
    expect(day(host, "2001-02-12").querySelector("[data-mood]")).toBeNull();
    // Another App's coloured mark is not a Mood.
    expect(day(host, "2001-02-11").getAttribute("aria-label")).toBe(`${formatHuman("2001-02-11")}, not written`);
    expect(day(host, "2001-02-11").querySelector("[data-mood]")).toBeNull();
  });

  it("marks a day with photos, today, the picked day and days ahead, each by more than colour", () => {
    const { host } = render([note("2001-02-13", "Beach.\n\n![[beach.jpg]]")], "2001-02-13");
    expect(day(host, "2001-02-13").getAttribute("aria-label")).toBe(`${formatHuman("2001-02-13")}, written, with photos`);
    expect(day(host, "2001-02-13").querySelector("svg[data-photo]")).not.toBeNull();
    expect(day(host, "2001-02-13").getAttribute("aria-pressed")).toBe("true");
    expect(day(host, "2001-02-14").getAttribute("aria-pressed")).toBe("false");
    expect(day(host, TODAY).getAttribute("aria-current")).toBe("date");
    expect(day(host, "2001-02-21").hasAttribute("data-ahead")).toBe(true);
    expect(day(host, TODAY).hasAttribute("data-ahead")).toBe(false);
  });

  it("shows the picked Day beside the month, to read; another day is picked in place, and the picked one again or Open page goes to Page", () => {
    const { host, go } = render([note("2001-02-13", "Lunch."), note("2001-02-14", "Valentine's.")], "2001-02-14");
    const picked = host.querySelector("[aria-label='Picked Day']")!;
    expect(picked.querySelector("[data-testid='reading']")?.textContent).toBe("Valentine's.");
    expect(host.querySelector("textarea, [contenteditable='true']")).toBeNull();
    act(() => day(host, "2001-02-13").click());
    expect(go).toHaveBeenLastCalledWith("month", "2001-02-13");
    act(() => day(host, "2001-02-14").click());
    expect(go).toHaveBeenLastCalledWith("page", "2001-02-14");
    go.mockClear();
    act(() => button(host, /Open page$/).click());
    expect(go).toHaveBeenLastCalledWith("page", "2001-02-14");
  });

  it("says Nothing written for a picked day not written", () => {
    const { host } = render([note("2001-02-13", "Lunch.")], "2001-02-15");
    expect(host.querySelector("[aria-label='Picked Day']")!.textContent).toContain("Nothing written.");
  });

  it("says so when no Day is written yet, and offers to write today", () => {
    const { host, go } = render([note(TODAY, DAILY_TEMPLATE)], TODAY);
    expect(host.textContent).toContain("No Day written yet");
    act(() => button(host, /Write today/).click());
    expect(go).toHaveBeenLastCalledWith("page", TODAY);
  });

  it("shows nothing but waits while the store is read", () => {
    const { host } = render([], TODAY, { loaded: false });
    expect(host.textContent).not.toContain("No Day written yet");
    expect(host.querySelectorAll("button[data-date]")).toHaveLength(0);
  });

  it("opens in well under a second with ten years of Days", () => {
    const days = Array.from({ length: 3650 }, (_, i) => note(new Date(Date.UTC(1991, 0, 1 + i)).toISOString().slice(0, 10), `Day ${i}, and its words.\n\n![[p${i}.jpg]]`));
    const start = performance.now();
    const { host } = render(days, "2000-06-15");
    expect(performance.now() - start).toBeLessThan(1000);
    expect(host.querySelectorAll("button[data-date]")).toHaveLength(30);
  });

  it("gives each week a dot that leads to its review, a written one told from a missing one by shape and name", () => {
    const { host } = render([note("2001-02-13", "Lunch.")], "2001-02-14", { reviews: [note("2001-W07", "A good week."), note("2001-W06", "## How the week went\n\n")] });
    const dot = (week: string) => host.querySelector<HTMLAnchorElement>(`[data-week='${week}'] a`)!;
    expect(dot("2001-W07").getAttribute("href")).toBe("/app/journal/p/2001-W07");
    expect(dot("2001-W07").getAttribute("aria-label")).toBe("Week 7, 2001 review, written");
    expect(dot("2001-W07").querySelector("[data-written]")).not.toBeNull();
    // A review holding only its Template is not written.
    expect(dot("2001-W06").getAttribute("aria-label")).toBe("Week 6, 2001 review, not written");
    expect(dot("2001-W06").querySelector("[data-written]")).toBeNull();
    expect(dot("2001-W05").getAttribute("aria-label")).toBe("Week 5, 2001 review, not written");
  });

  it("shows the month's, quarter's and year's reviews, each leading to its page", () => {
    const { host } = render([note("2001-02-13", "Lunch.")], "2001-02-14", { reviews: [note("2001-Q1", "A quiet quarter.")] });
    // The month is named in the desk's language, as the screen names it.
    const february = periodLabel("2001-02");
    const links = [...host.querySelectorAll<HTMLAnchorElement>(`nav[aria-label='Reviews of ${february}'] a`)];
    expect(links.map((a) => a.getAttribute("href"))).toEqual(["/app/journal/p/2001-02", "/app/journal/p/2001-Q1", "/app/journal/p/2001"]);
    expect(links.map((a) => a.textContent)).toEqual([`${february}Write the review`, "Q1 2001A quiet quarter.", "2001Write the review"]);
  });

  it("draws the month's and the picked Day's titles in the type a theme may set, and opening words in its reading font (#885)", () => {
    const { host } = render([note("2001-02-13", "Lunch by the river."), note("2001-02-14", "Valentine's.")], "2001-02-14");
    expect(host.querySelector("section > h2.title-part")?.textContent).toBe(periodLabel("2001-02"));
    expect(host.querySelector("[aria-label='Picked Day'] > .title-part-day")?.textContent).toBe(formatHuman("2001-02-14"));
    expect(day(host, "2001-02-13").querySelector(".font-reading")?.textContent).toBe("Lunch by the river.");
  });
});

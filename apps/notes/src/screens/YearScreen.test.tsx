// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router";

// The Mood's day marks, as the Mood App gives them through the Daylog Contract; each call's stretch is kept.
const marks = vi.hoisted(() => ({ map: new Map<string, { appId: string; label: string; color?: string; order?: number }>(), asked: [] as [string, string][] }));
vi.mock("@lifeline/core", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@lifeline/core")>()),
  useDayMarks: (from: string, to: string) => {
    marks.asked.push([from, to]);
    return marks.map;
  },
}));

import { YearScreen } from "./YearScreen";
import { DAILY_TEMPLATE, type Note } from "../domain/types";
import { writtenDates } from "../domain/written";
import { periodLabel } from "../domain/periods";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
// The desk: Year has room for its Shade by switch as a toggle, not a select.
Object.defineProperty(HTMLElement.prototype, "clientWidth", { configurable: true, get: () => 1280 });
window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;

let root: Root | null = null;
beforeEach(() => localStorage.clear());
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = "";
  marks.map = new Map();
  marks.asked = [];
});

const TODAY = "2001-06-20";
const note = (title: string, body: string) => ({ id: title, type: "daily", title, body }) as Note;

function render(dailies: Note[], date: string, opts: { loaded?: boolean; reviews?: Note[] } = {}) {
  const go = vi.fn();
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() =>
    root!.render(
      <MemoryRouter>
        <YearScreen dailies={dailies} reviews={opts.reviews ?? []} written={writtenDates(dailies)} date={date} today={TODAY} loaded={opts.loaded ?? true} go={go} />
      </MemoryRouter>,
    ),
  );
  return { host, go };
}

const months = (host: HTMLElement) => [...host.querySelectorAll<HTMLButtonElement>("button[data-month]")];
const month = (host: HTMLElement, key: string) => host.querySelector<HTMLButtonElement>(`button[data-month='${key}']`)!;
const shadeBy = (host: HTMLElement, name: string) => [...host.querySelectorAll<HTMLButtonElement>("[aria-label='Shade by'] [role='radio']")].find((b) => b.textContent === name)!;

describe("Year", () => {
  it("shows the open Day's year as twelve months, each named by how many Days it holds, a Template-only Day not counted", () => {
    const { host } = render([note("2001-02-13", "Lunch."), note("2001-02-14", "Valentine's."), note("2001-03-01", DAILY_TEMPLATE), note("2000-02-13", "Last year.")], "2001-02-14");
    expect(months(host).map((m) => m.getAttribute("data-month"))).toEqual(Array.from({ length: 12 }, (_, i) => `2001-${String(i + 1).padStart(2, "0")}`));
    expect(month(host, "2001-02").getAttribute("aria-label")).toBe(`${periodLabel("2001-02")}, 2 Days written`);
    expect(month(host, "2001-03").getAttribute("aria-label")).toBe(`${periodLabel("2001-03")}, no Day written`);
  });

  it("says a month ahead is ahead", () => {
    const { host } = render([note("2001-02-13", "Lunch.")], "2001-02-14");
    expect(month(host, "2001-07").getAttribute("aria-label")).toBe(`${periodLabel("2001-07")}, ahead`);
    expect(month(host, "2001-06").getAttribute("aria-label")).toBe(`${periodLabel("2001-06")}, no Day written`);
    // Seen too, in place of the count.
    expect(month(host, "2001-07").textContent).toContain("ahead");
    expect(month(host, "2001-06").textContent).not.toContain("ahead");
  });

  it("says the Days a month ahead holds rather than that it is ahead", () => {
    const { host } = render([note("2001-02-13", "Lunch."), note("2001-07-04", "Plans written ahead.")], "2001-02-14");
    expect(month(host, "2001-07").getAttribute("aria-label")).toBe(`${periodLabel("2001-07")}, 1 Day written`);
    expect(month(host, "2001-07").textContent).not.toContain("ahead");
    expect(month(host, "2001-07").hasAttribute("data-ahead")).toBe(true);
  });

  it("on a phone the empty state's Write today is 44 px to touch", () => {
    const desk = window.matchMedia;
    window.matchMedia = ((q: string) => ({ matches: true, media: q, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
    try {
      const { host } = render([], "2001-02-14");
      const write = [...host.querySelectorAll("button")].find((b) => b.textContent?.includes("Write today"))!;
      expect(write.getAttribute("data-size")).toBe("touch");
    } finally {
      window.matchMedia = desk;
    }
  });

  it("opens a month at Month, on the open Day's day of it", () => {
    const { host, go } = render([note("2001-02-13", "Lunch.")], "2001-01-31");
    act(() => month(host, "2001-02").click());
    expect(go).toHaveBeenLastCalledWith("month", "2001-02-28");
  });

  it("reads the Mood once for the year, and shades by it at first, with its legend", () => {
    marks.map = new Map([["2001-02-13", { appId: "mood", label: "🙂 Good", color: "red" }], ["2001-02-11", { appId: "workout", label: "💪 Legs", color: "blue" }]]);
    const { host } = render([note("2001-02-13", "Lunch.")], "2001-02-14");
    expect(marks.asked.length).toBeGreaterThan(0);
    expect(marks.asked.every(([from, to]) => from === "2001-01-01" && to === "2001-12-31")).toBe(true);
    expect(month(host, "2001-02").querySelector("[data-date='2001-02-13']")?.getAttribute("data-shade")).toBe("mood");
    // Another App's coloured mark is not a Mood.
    expect(month(host, "2001-02").querySelector("[data-date='2001-02-11']")?.hasAttribute("data-shade")).toBe(false);
    expect(host.querySelector("[aria-label='Legend']")?.textContent).toContain("Good");
  });

  it("lists the Moods in the legend in their own order, not the days'", () => {
    const mood = (label: string, order: number) => ({ appId: "mood", label, color: "red", order });
    marks.map = new Map([["2001-02-11", mood("😄 Great", 5)], ["2001-02-12", mood("😞 Rough", 1)], ["2001-02-13", mood("🙂 Good", 4)]]);
    const { host } = render([note("2001-02-13", "Lunch.")], "2001-02-14");
    expect([...host.querySelectorAll("[aria-label='Legend'] li")].map((li) => li.textContent)).toEqual(["😞 Rough", "🙂 Good", "😄 Great", "written, no Mood"]);
  });

  it("shades by words once chosen, with its legend, and keeps the choice on this device", () => {
    const { host } = render([note("2001-02-13", "word ".repeat(150)), note("2001-02-14", "Short.")], "2001-02-14");
    act(() => shadeBy(host, "Words").click());
    expect(month(host, "2001-02").querySelector("[data-date='2001-02-13']")?.getAttribute("data-shade")).toBe("2");
    expect(month(host, "2001-02").querySelector("[data-date='2001-02-14']")?.getAttribute("data-shade")).toBe("1");
    expect(host.querySelector("[aria-label='Legend']")?.textContent).toContain("700+");
    act(() => root?.unmount());
    root = null;
    const again = render([note("2001-02-13", "word ".repeat(150))], "2001-02-14");
    expect(month(again.host, "2001-02").querySelector("[data-date='2001-02-13']")?.getAttribute("data-shade")).toBe("2");
  });

  it("has one bar per year, the open one current, each jumping to its year", () => {
    const { host, go } = render([note("1999-05-01", "Long ago."), note("2001-02-13", "Lunch.")], "2001-02-14");
    const bars = [...host.querySelectorAll<HTMLButtonElement>("nav[aria-label='Years'] button")];
    expect(bars.map((b) => b.getAttribute("aria-label"))).toEqual(["1999, 1 Day written", "2000, no Day written", "2001, 1 Day written"]);
    expect(bars[2]!.getAttribute("aria-current")).toBe("true");
    act(() => bars[0]!.click());
    expect(go).toHaveBeenLastCalledWith("year", "1999-02-14");
  });

  it("brings the open year's bar into view when Year opens", () => {
    const seen: string[] = [];
    const before = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function (this: Element) {
      seen.push(this.getAttribute("aria-label") ?? "");
    };
    try {
      render([note("1990-05-01", "Long ago."), note("2001-02-13", "Lunch.")], "2001-02-14");
      expect(seen).toEqual(["2001, 1 Day written"]);
    } finally {
      Element.prototype.scrollIntoView = before;
    }
  });

  it("shows the year's review, leading to its page", () => {
    const { host } = render([note("2001-02-13", "Lunch.")], "2001-02-14", { reviews: [note("2001", "A year of rivers.")] });
    const review = host.querySelector<HTMLAnchorElement>("a[href='/app/journal/p/2001']")!;
    expect(review.textContent).toContain("A year of rivers.");
  });

  it("says so when no Day is written yet, and offers to write today", () => {
    const { host, go } = render([note(TODAY, DAILY_TEMPLATE)], TODAY);
    expect(host.textContent).toContain("No Day written yet");
    act(() => [...host.querySelectorAll("button")].find((b) => /Write today/.test(b.textContent ?? ""))!.click());
    expect(go).toHaveBeenLastCalledWith("page", TODAY);
  });

  it("shows nothing but waits while the store is read", () => {
    const { host } = render([], TODAY, { loaded: false });
    expect(host.textContent).not.toContain("No Day written yet");
    expect(months(host)).toHaveLength(0);
  });

  it("opens in well under a second with ten years of Days", () => {
    const days = Array.from({ length: 3650 }, (_, i) => note(new Date(Date.UTC(1991, 0, 1 + i)).toISOString().slice(0, 10), `Day ${i}, and its words.\n\n![[p${i}.jpg]]`));
    const start = performance.now();
    const { host } = render(days, "2000-06-15");
    act(() => shadeBy(host, "Words").click());
    expect(performance.now() - start).toBeLessThan(1000);
    expect(months(host)).toHaveLength(12);
  });
});

// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router";
import { formatHuman, type LinkIndex } from "@lifeline/core";

// The open Day is read through the editor's reading mode; what it draws is the editor's own business.
vi.mock("@lifeline/editor", () => ({
  MarkdownView: ({ body }: { body: string }) => <div data-testid="reading">{body}</div>,
}));

// Counted, to see which rows draw again: each closed Day's row and each week's line reads its own words once a drawing.
const words = vi.hoisted(() => ({ calls: 0 }));
vi.mock("../domain/written", async (importOriginal) => {
  const real = await importOriginal<typeof import("../domain/written")>();
  return {
    ...real,
    ownWords: (body: string) => {
      words.calls++;
      return real.ownWords(body);
    },
  };
});

import { DaysScreen } from "./DaysScreen";
import { DAILY_TEMPLATE, type Note } from "../domain/types";
import { writtenDates } from "../domain/written";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** The sentinels being watched; `scrollToEnd` tells each it came into view. */
let watched: { cb: IntersectionObserverCallback; el: Element }[] = [];
beforeEach(() => {
  watched = [];
  // The desk: `useNarrow()` answers with the viewport here, which jsdom can't measure.
  window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
  globalThis.IntersectionObserver = class {
    constructor(private cb: IntersectionObserverCallback) {}
    observe(el: Element) {
      watched.push({ cb: this.cb, el });
    }
    disconnect() {
      watched = watched.filter((w) => w.cb !== this.cb);
    }
    unobserve() {}
    takeRecords() {
      return [];
    }
  } as unknown as typeof IntersectionObserver;
});
const scrollToEnd = () =>
  act(() => {
    for (const { cb, el } of [...watched]) cb([{ isIntersecting: true, target: el } as IntersectionObserverEntry], {} as IntersectionObserver);
  });

let root: Root | null = null;
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = "";
});

const TODAY = "2026-12-29";
const index = { byId: new Map() } as unknown as LinkIndex;
const note = (title: string, body: string) => ({ id: title, type: "daily", title, body }) as Note;

const review = (title: string, body: string) => ({ id: title, type: "week", title, body }) as Note;

function render(dailies: Note[], date: string, opts: { loaded?: boolean; weeks?: Note[] } = {}) {
  const go = vi.fn();
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  const show = (day: string, loaded = opts.loaded ?? true) =>
    act(() =>
      root!.render(
        <MemoryRouter>
          <DaysScreen dailies={dailies} weeks={opts.weeks ?? []} written={writtenDates(dailies)} date={day} today={TODAY} loaded={loaded} index={index} go={go} />
        </MemoryRouter>,
      ),
    );
  show(date);
  return { host, go, show };
}

const rows = (host: HTMLElement) => [...host.querySelectorAll("ol[aria-label='Days'] > li[data-date]")].map((li) => li.getAttribute("data-date"));
const button = (host: HTMLElement, name: RegExp) => [...host.querySelectorAll("button")].find((b) => name.test(b.textContent ?? ""))!;

describe("Days", () => {
  it("lists the written Days newest first, each with its date and opening words, never a Day holding only its Template", () => {
    const { host } = render([note("2025-04-02", "Rain all day."), note("2025-04-03", DAILY_TEMPLATE), note("2025-04-05", "Sun, at last.")], "2025-04-05");
    expect(rows(host)).toEqual(["2025-04-05", "2025-04-02"]);
    const other = host.querySelector("li[data-date='2025-04-02']")!;
    expect(other.textContent).toContain(formatHuman("2025-04-02"));
    expect(other.textContent).toContain("Rain all day.");
  });

  it("reads opening words without their Markdown, a Day's and a review's", () => {
    const { host } = render([note("2025-04-02", "**Rain** with [[Ada Lovelace|Ada]]."), note("2025-04-05", "Sun.")], "2025-04-05", { weeks: [review("2025-W14", "A _slow_ week in [[Cork]].")] });
    expect(host.querySelector("li[data-date='2025-04-02']")!.textContent).toContain("Rain with Ada.");
    expect(host.querySelector("a[href$='2025-W14']")!.textContent).toContain("A slow week in Cork.");
  });

  it("shows the open Day in full, to read, not to edit", () => {
    const { host } = render([note("2025-04-02", "Rain.\n\nThen more rain.")], "2025-04-02");
    const open = host.querySelector("li[data-date='2025-04-02']")!;
    expect(open.getAttribute("aria-current")).toBe("date");
    expect(open.querySelector("[data-testid='reading']")?.textContent).toBe("Rain.\n\nThen more rain.");
    expect(host.querySelector("textarea, [contenteditable='true']")).toBeNull();
  });

  it("opens another Day in place, and goes to Page from the open Day or Open page", () => {
    const { host, go } = render([note("2025-04-02", "Rain."), note("2025-04-05", "Sun.")], "2025-04-05");
    act(() => button(host, /Rain\./).click());
    expect(go).toHaveBeenLastCalledWith("days", "2025-04-02");
    act(() => button(host, new RegExp(formatHuman("2025-04-05"))).click());
    expect(go).toHaveBeenLastCalledWith("page", "2025-04-05");
    go.mockClear();
    act(() => button(host, /Open page$/).click());
    expect(go).toHaveBeenLastCalledWith("page", "2025-04-05");
  });

  it("keeps focus on a Day picked from the list, on its date, so Enter again goes to Page", () => {
    const { host, show } = render([note("2025-04-02", "Rain."), note("2025-04-05", "Sun.")], "2025-04-05");
    const row = button(host, /Rain\./);
    act(() => {
      row.focus();
      row.click();
    });
    show("2025-04-02");
    expect(document.activeElement).toBe(button(host, new RegExp(`^${formatHuman("2025-04-02")}$`)));
  });

  it("leaves focus alone when the open Day moves some other way", () => {
    const { host, show } = render([note("2025-04-02", "Rain."), note("2025-04-05", "Sun.")], "2025-04-05");
    show("2025-04-02");
    expect(host.contains(document.activeElement)).toBe(false);
  });

  it("shows the open Day even when it is not written", () => {
    const { host } = render([note("2025-04-01", "Rain."), note("2025-04-05", "Sun.")], "2025-04-03");
    expect(rows(host)).toEqual(["2025-04-05", "2025-04-03", "2025-04-01"]);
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
    expect(rows(host)).toEqual([]);
  });

  it("brings the open Day into view once the store has been read", () => {
    const scrolled: Element[] = [];
    // jsdom draws nothing, so it has no scrollIntoView of its own.
    Element.prototype.scrollIntoView = function (this: Element) {
      scrolled.push(this);
    };
    try {
      const { host, show } = render([note("2025-04-02", "Rain."), note("2025-04-05", "Sun.")], "2025-04-02", { loaded: false });
      expect(scrolled).toEqual([]);
      show("2025-04-02", true);
      expect(scrolled).toEqual([host.querySelector("li[data-date='2025-04-02']")]);
    } finally {
      delete (Element.prototype as Partial<Element>).scrollIntoView;
    }
  });

  it("arrives with the open Day at the top, its words loading below it, then moves only as far as another Day needs", () => {
    const blocks: unknown[] = [];
    Element.prototype.scrollIntoView = (arg) => void blocks.push((arg as ScrollIntoViewOptions).block);
    try {
      const { show } = render([note("2025-04-02", "Rain."), note("2025-04-05", "Sun.")], "2025-04-02");
      show("2025-04-05");
      expect(blocks).toEqual(["start", "nearest"]);
    } finally {
      delete (Element.prototype as Partial<Element>).scrollIntoView;
    }
  });

  it("keeps the place read at when newer Days are drawn above it", () => {
    const days = Array.from({ length: 60 }, (_, i) => note(new Date(Date.UTC(2000, 0, 1 + i)).toISOString().slice(0, 10), "Words."));
    const { host } = render(days, "2000-01-30");
    const scroller = host.querySelector("ol[aria-label='Days']")!.parentElement!;
    // jsdom lays nothing out: a row is 100 px high here.
    Object.defineProperty(scroller, "scrollHeight", { get: () => scroller.querySelectorAll("li[data-date]").length * 100 });
    scroller.scrollTop = 30;
    act(() => button(host, /Newer Days/).click());
    expect(rows(host)).toHaveLength(28);
    expect(scroller.scrollTop).toBe(1430);
  });

  it("draws 14 Days from the open one, then 14 more as the end comes into view, and newer ones on asking", () => {
    // 60 written Days, one a day from 2000-01-01: the open one is the 30th newest.
    const days = Array.from({ length: 60 }, (_, i) => note(new Date(Date.UTC(2000, 0, 1 + i)).toISOString().slice(0, 10), "Words."));
    const { host } = render(days, "2000-01-30");
    expect(rows(host)).toHaveLength(14);
    expect(rows(host)[0]).toBe("2000-01-30");
    scrollToEnd();
    expect(rows(host)).toHaveLength(28);
    act(() => button(host, /Newer Days/).click());
    expect(rows(host)[0]).toBe("2000-02-13");
    expect(rows(host)).toHaveLength(42);
  });

  it("draws only the new rows as the list grows, and only the Days that change when the open one moves", () => {
    const days = Array.from({ length: 60 }, (_, i) => note(new Date(Date.UTC(2000, 0, 1 + i)).toISOString().slice(0, 10), "Words."));
    const { host, show } = render(days, "2000-01-30");
    const drawn = () => host.querySelectorAll("ol[aria-label='Days'] > li[data-date]:not([aria-current]), ol[aria-label='Days'] a").length;
    const before = drawn();
    words.calls = 0;
    scrollToEnd();
    expect(words.calls).toBe(drawn() - before);
    words.calls = 0;
    // Opening a Day drawn in the list: it becomes the open one, and the one open before becomes a row again.
    act(() => button(host, /Words\./).click());
    show("2000-01-29");
    expect(words.calls).toBe(1);
  });

  it("folds quiet days into one line that opens to them, and closes again", () => {
    const { host, go } = render([note("2025-04-01", "Rain."), note("2025-04-06", "Sun.")], "2025-04-06");
    const fold = () => button(host, /4 quiet days/);
    expect(fold().getAttribute("aria-expanded")).toBe("false");
    act(() => fold().click());
    expect(fold().getAttribute("aria-expanded")).toBe("true");
    expect(rows(host)).toEqual(["2025-04-06", "2025-04-05", "2025-04-04", "2025-04-03", "2025-04-02", "2025-04-01"]);
    act(() => button(host, new RegExp(formatHuman("2025-04-03"))).click());
    expect(go).toHaveBeenLastCalledWith("days", "2025-04-03");
    act(() => fold().click());
    expect(rows(host)).toEqual(["2025-04-06", "2025-04-01"]);
  });

  it("closes only the half of an opened quiet run that is clicked, once the open Day splits it", () => {
    const { host, show } = render([note("2025-04-01", "Rain."), note("2025-04-13", "Sun.")], "2025-04-13");
    act(() => button(host, /11 quiet days/).click());
    show("2025-04-07");
    const folds = () => [...host.querySelectorAll("button[aria-expanded]")];
    expect(folds().map((b) => b.getAttribute("aria-expanded"))).toEqual(["true", "true"]);
    act(() => (folds()[0] as HTMLButtonElement).click());
    expect(folds().map((b) => b.getAttribute("aria-expanded"))).toEqual(["false", "true"]);
    expect(rows(host)).toEqual(["2025-04-13", "2025-04-07", "2025-04-06", "2025-04-05", "2025-04-04", "2025-04-03", "2025-04-02", "2025-04-01"]);
  });

  it("says one quiet day in the singular", () => {
    const { host } = render([note("2025-04-01", "Rain."), note("2025-04-03", "Sun.")], "2025-04-03");
    expect(button(host, /quiet/).textContent).toBe("1 quiet day");
  });

  it("keeps the clicked line in view when the days it opens push the open Day past the window", () => {
    const { host } = render([note("2025-03-01", "Rain."), note("2025-04-30", "Sun.")], "2025-03-01");
    act(() => button(host, /quiet days/).click());
    expect(button(host, /quiet days/)).toBeDefined();
    expect(rows(host)[0]).toBe("2025-04-30");
  });

  it("gives each week a line with its review's opening words, leading to it, or Write the review", () => {
    const weeks = [review("2025-W15", "## How the week went\n\nA slow, good week.\n\n## What mattered\n\n"), review("2025-W14", "## How the week went\n\n## What mattered\n\n")];
    const { host } = render([note("2025-04-01", "Rain."), note("2025-04-08", "Sun.")], "2025-04-08", { weeks });
    const lines = [...host.querySelectorAll<HTMLAnchorElement>("ol[aria-label='Days'] a")];
    expect(lines.map((a) => a.getAttribute("href"))).toEqual(["/app/journal/p/2025-W15", "/app/journal/p/2025-W14"]);
    expect(lines[0]!.textContent).toBe("Week 15, 2025A slow, good week.");
    // A review holding only its Template is not written.
    expect(lines[1]!.textContent).toBe("Week 14, 2025Write the review");
  });

  it("draws the Days' dates in the type a theme may set, and opening words in its reading font (#885)", () => {
    const { host } = render([note("2026-12-28", "Rain."), note("2026-12-27", "Sun.")], "2026-12-28");
    expect(host.querySelector("[data-date='2026-12-28'] > .title-part-day")?.textContent).toBe(formatHuman("2026-12-28"));
    expect(host.querySelector("[data-date='2026-12-27'] .title-part-sm")?.textContent).toBe(formatHuman("2026-12-27"));
    expect(host.querySelector("[data-date='2026-12-27'] .font-reading")?.textContent).toBe("Sun.");
  });
});

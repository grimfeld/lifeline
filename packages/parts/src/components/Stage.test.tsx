// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { addDays, todayStr } from "@lifeline/core";
import { toast, Toaster } from "@lifeline/ui";
import { Stage, type StageAdd, type StageArtworkEntry, type StageEntry, type WaitingEntry } from "./Stage";
import { BookPlayer } from "./BookPlayer";
import { click, control, datePicker, fill, has, peekTests, pickDay, pickerShows, settle, show } from "../testing";

/** The stage's own states (ADR 0140): folding, today's artwork and the empty stage. The Apps' tests cover their works on it. */
peekTests([]);

const entry = (id: string, startedOn: string, fields: Partial<StageEntry> = {}): StageEntry => ({
  id,
  appId: "arcade",
  type: "game",
  title: id,
  maker: "",
  year: 0,
  startedOn,
  coverUrl: "",
  cover: "portrait",
  doing: "Playing",
  finishVerb: "Finish",
  run: null,
  readNext: async () => {},
  finish: () => {},
  menu: (trigger) => trigger,
  ...fields,
});

const kiss = (open = () => {}): StageArtworkEntry => ({ id: "kiss", title: "The Kiss", maker: "Gustav Klimt", year: "1908", imageUrl: "", place: "Vienna 1900 · Room 1", open });

const waiting = (id: string, start = () => {}): WaitingEntry => ({ id, appId: "library", type: "book", title: id, maker: "", coverUrl: "", cover: "portrait", addedOn: "2026-01-01", slottedOn: "", startVerb: "Start", start });

const heading = () => document.querySelector("h2")?.textContent;

/** The stage as Culture holds it: the choice and the fold handed in. */
function Held(props: Omit<Parameters<typeof Stage>[0], "chosenId" | "onChoose" | "folded" | "onFold">) {
  const [chosenId, onChoose] = useState<string | null>(null);
  const [folded, onFold] = useState(false);
  return <Stage {...props} chosenId={chosenId} onChoose={onChoose} folded={folded} onFold={onFold} />;
}

describe("loading the stage", () => {
  /** The min-height classes of the stage region: what keeps the Cards below still. */
  const height = () => [...(document.querySelector('[aria-label="In progress"]')?.classList ?? [])].filter((c) => c.includes("min-h-"));
  const noop = () => {};

  it.each([
    ["open", false, [entry("Hades", "2026-12-01")]],
    ["folded", true, [entry("Hades", "2026-12-01")]],
    ["empty", false, []],
    ["folded and empty", true, []],
  ] as const)("keeps one height from loading to loaded when %s", async (_state, folded, works) => {
    await show(<Stage works={undefined} folded={folded} onFold={noop} />);
    expect(document.querySelector('[aria-busy="true"]')).not.toBeNull();
    const loading = height();
    await show(<Stage works={[...works]} artwork={null} folded={folded} onFold={noop} />);
    expect(document.querySelector('[aria-busy="true"]')).toBeNull();
    expect(loading.length).toBeGreaterThan(0);
    expect(height()).toEqual(loading);
  });

  it("holds a folded stage lower than an open one", async () => {
    await show(<Stage works={undefined} folded={false} onFold={noop} />);
    const open = height();
    await show(<Stage works={undefined} folded onFold={noop} />);
    expect(height()).not.toEqual(open);
  });
});

describe("the player's box", () => {
  /** The height classes of the box a Player draws in: what keeps the stage one height whatever the medium. */
  const boxHeight = () => [...(document.querySelector('[data-stage="player"]')?.classList ?? [])].filter((c) => /^(cq-md:)?h-/.test(c));

  it("holds the open book at the same fixed height as a plain cover", async () => {
    await show(<Stage works={[entry("Hades", "2026-12-01")]} players={{ book: BookPlayer }} />);
    const cover = boxHeight();
    await show(<Stage works={[entry("Dune", "2026-12-01", { appId: "library", type: "book", doing: "Reading" })]} players={{ book: BookPlayer }} />);
    expect(document.querySelector('[data-stage="player"] .bg-paper')).not.toBeNull();
    expect(cover.length).toBeGreaterThan(0);
    expect(boxHeight()).toEqual(cover);
  });
});

describe("folding the stage", () => {
  it("shrinks it to a small cover with the same title, progress and buttons, and stays folded when switching works", async () => {
    await show(<Held works={[entry("Hades", "2026-12-01"), entry("Celeste", "2026-11-01")]} />);
    expect(document.querySelector('[data-stage="player"]')).not.toBeNull();
    await click(control("Fold the player away", "button"));
    expect(document.querySelector('[data-stage="player"]')).toBeNull();
    expect(heading()).toBe("Hades");
    expect(has("Finish", "button")).toBe(true);
    expect(has("More actions", "button")).toBe(true);
    await click(control("Celeste, playing", "button"));
    expect(heading()).toBe("Celeste");
    expect(document.querySelector('[data-stage="player"]')).toBeNull();
    await click(control("Open the player", "button"));
    expect(document.querySelector('[data-stage="player"]')).not.toBeNull();
  });
});

describe("today's artwork", () => {
  it("ends the strip, and its main button opens its Exhibition", async () => {
    const open = vi.fn();
    await show(<Held works={[entry("Hades", "2026-12-01")]} artwork={kiss(open)} />);
    const strip = [...document.querySelectorAll('[aria-label="Works in progress"] button')].map((b) => b.getAttribute("aria-label"));
    expect(strip).toEqual(["Hades, playing", "The Kiss, on display today"]);
    await click(control("The Kiss, on display today", "button"));
    expect(heading()).toBe("The Kiss");
    expect(document.body.textContent).toContain("On display today");
    expect(document.body.textContent).toContain("Vienna 1900 · Room 1");
    await click(control("Walk the exhibition", "button"));
    expect(open).toHaveBeenCalledOnce();
  });

  it("is on the stage when nothing is in progress", async () => {
    await show(<Held works={[]} artwork={kiss()} />);
    expect(heading()).toBe("The Kiss");
  });

  it("holds its image's room before the image arrives, so nothing below moves when it loads", async () => {
    await show(<Held works={[]} artwork={{ ...kiss(), imageUrl: "https://example.test/kiss.jpg" }} />);
    const img = document.querySelector('[data-stage="player"] img');
    expect(img?.classList.contains("object-contain")).toBe(true);
    // The wall it hangs on keeps a fixed height, whatever the image.
    expect(img?.closest('[data-player="frame"]')?.classList.contains("h-72")).toBe(true);
  });

  it("is not in the strip when nothing hangs", async () => {
    await show(<Held works={[entry("Hades", "2026-12-01")]} artwork={null} />);
    expect(has(/on display today/, "button")).toBe(false);
  });
});

describe("the empty stage", () => {
  it("says so and offers up to three works waiting, each with its start verb", async () => {
    const start = vi.fn();
    await show(<Held works={[]} artwork={null} waiting={[waiting("Dune", start), waiting("Emma"), waiting("Ulysses"), waiting("Middlemarch")]} />);
    expect(heading()).toBe("Nothing in progress");
    expect(has(/^Start /, "button") && document.querySelectorAll('[aria-label^="Start "]').length).toBe(3);
    await click(control("Start Dune", "button"));
    expect(start).toHaveBeenCalledOnce();
  });

  it("offers Add when nothing is waiting, which opens an App's add", async () => {
    function AddBook({ open }: { open: boolean; onOpenChange: (o: boolean) => void }) {
      return open ? <p>Adding a book</p> : null;
    }
    const adds: StageAdd[] = [{ label: "Add to Library", dialog: AddBook }];
    await show(<Held works={[]} artwork={null} waiting={[]} adds={adds} />);
    await click(control("Add", "button"));
    await click(control("Add to Library", "menuitem"));
    expect(document.body.textContent).toContain("Adding a book");
  });
});

describe("finishing from the stage", () => {
  /** A shelf as an App keeps it: finishing takes the work out of what is in progress, Not done yet puts it back. */
  function Shelf({ titles, sheet = true, log = [], refuse = [] }: { titles: string[]; sheet?: boolean; log?: string[]; refuse?: ("undo" | "patch" | "correct")[] }) {
    const [doing, setDoing] = useState(titles);
    const works = doing.map((t) =>
      entry(t, `2026-12-${String(20 - titles.indexOf(t)).padStart(2, "0")}`, {
        appId: "library",
        type: "book",
        doing: "Reading",
        finish: () => {
          log.push(`toast ${t}`);
          setDoing((d) => d.filter((x) => x !== t));
        },
        sheet: sheet
          ? {
              done: "Read",
              liked: false,
              rating: 0,
              review: "",
              finish: async () => {
                log.push(`finish ${t}`);
                setDoing((d) => d.filter((x) => x !== t));
              },
              undo: async () => {
                log.push(`undo ${t}`);
                if (refuse.includes("undo")) throw new Error("Undo refused");
                setDoing((d) => [...d, t]);
              },
              patch: async (p) => {
                if (refuse.includes("patch")) throw new Error(`Save refused: ${Object.keys(p).join()}`);
                log.push(`patch ${t} ${JSON.stringify(p)}`);
              },
              correct: async (day) => {
                if (refuse.includes("correct")) throw new Error("Read can't be before Started (Sun 20 Dec 2026).");
                log.push(`correct ${t} ${day}`);
              },
            }
          : undefined,
      }),
    );
    return <Held works={works} />;
  }
  const dialog = () => document.querySelector('[role="dialog"]');

  it("opens the finish sheet, keeps the work on the stage until it closes, then moves to the next in the strip", async () => {
    const log: string[] = [];
    await show(<Shelf titles={["Dune", "Emma", "Ulysses"]} log={log} />);
    await click(control("Emma, reading", "button"));
    await click(control("Finish", "button"));
    expect(log).toEqual(["finish Emma"]);
    expect(dialog()?.textContent).toContain("Emma");
    expect(heading()).toBe("Emma");
    await click(control("Close", "button"));
    expect(dialog()).toBeNull();
    expect(heading()).toBe("Ulysses");
    expect(has("Emma, reading", "button")).toBe(false);
  });

  it("keeps the heart and the stars set in the sheet", async () => {
    const log: string[] = [];
    await show(<Shelf titles={["Dune"]} log={log} />);
    await click(control("Finish", "button"));
    await click(control("Like", "button"));
    await click(control("4 stars", "radio"));
    expect(log).toEqual(["finish Dune", 'patch Dune {"liked":true}', 'patch Dune {"rating":4}']);
    expect(control("Liked", "button").getAttribute("aria-pressed")).toBe("true");
    // The star set is the one that clears it.
    expect(control("Clear rating", "radio").getAttribute("aria-checked")).toBe("true");
  });

  it("Not done yet undoes the finish and keeps the work on the stage", async () => {
    const log: string[] = [];
    await show(<Shelf titles={["Dune", "Emma"]} log={log} />);
    await click(control("Finish", "button"));
    await click(control("Not done yet", "button"));
    expect(log).toEqual(["finish Dune", "undo Dune"]);
    expect(dialog()).toBeNull();
    expect(heading()).toBe("Dune");
    expect(has("Dune, reading", "button")).toBe(true);
  });

  /** How often `text` is on screen: a toast says it. */
  const said = (text: string) => document.body.textContent!.split(text).length - 1;

  it("a refused Not done yet says why and lets go of the stage", async () => {
    toast.dismiss();
    await show(
      <>
        <Shelf titles={["Dune", "Emma", "Ulysses"]} refuse={["undo"]} />
        <Toaster />
      </>,
    );
    await click(control("Finish", "button"));
    await click(control("Not done yet", "button"));
    await settle(50);
    expect(said("Undo refused")).toBe(1);
    await click(control("Ulysses, reading", "button"));
    expect(heading()).toBe("Ulysses");
    expect(has("Dune, reading", "button")).toBe(false);
  });

  it("a refused save in the sheet says why, once, and keeps nothing unsaved", async () => {
    toast.dismiss();
    await show(
      <>
        <Shelf titles={["Dune"]} refuse={["patch"]} />
        <Toaster />
      </>,
    );
    await click(control("Finish", "button"));
    await click(control("Like", "button"));
    expect(control("Like", "button").getAttribute("aria-pressed")).toBe("false");
    expect(said("Save refused: liked")).toBe(1);
    await click(control("Write", "button"));
    await fill("Your take", "Sand everywhere.");
    await click(control("Save", "button"));
    await settle(50);
    expect(said("Save refused: body")).toBe(1);
    expect(said("Review saved")).toBe(0);
    // The text stays in the editor, to try again or copy.
    expect((control("Your take") as HTMLTextAreaElement).value).toBe("Sand everywhere.");
    await click(control("Cancel", "button"));
    expect(dialog()?.textContent).toContain("Nothing written yet.");
  });

  it("closing the sheet keeps a Review still being written", async () => {
    const log: string[] = [];
    await show(<Shelf titles={["Dune", "Emma"]} log={log} />);
    await click(control("Finish", "button"));
    await click(control("Write", "button"));
    await fill("Your take", "Sand everywhere.");
    await click(control("Close", "button"));
    expect(log).toEqual(["finish Dune", 'patch Dune {"body":"Sand everywhere."}']);
    expect(dialog()).toBeNull();
    expect(heading()).toBe("Emma");
  });

  it("Not done yet keeps a Review still being written", async () => {
    const log: string[] = [];
    await show(<Shelf titles={["Dune", "Emma"]} log={log} />);
    await click(control("Finish", "button"));
    await click(control("Write", "button"));
    await fill("Your take", "Sand everywhere.");
    await click(control("Not done yet", "button"));
    expect(log).toEqual(["finish Dune", 'patch Dune {"body":"Sand everywhere."}', "undo Dune"]);
    expect(heading()).toBe("Dune");
  });

  it("closing saves no Review that was cancelled or left empty", async () => {
    const log: string[] = [];
    await show(<Shelf titles={["Dune", "Emma"]} log={log} />);
    await click(control("Finish", "button"));
    await click(control("Write", "button"));
    await fill("Your take", "Sand everywhere.");
    await click(control("Cancel", "button"));
    await click(control("Write", "button"));
    expect((control("Your take") as HTMLTextAreaElement).value).toBe("");
    await click(control("Close", "button"));
    expect(log).toEqual(["finish Dune"]);
    expect(dialog()).toBeNull();
  });

  it("a Review refused on closing keeps the sheet open with its text", async () => {
    toast.dismiss();
    const refuse: ("undo" | "patch" | "correct")[] = ["patch"];
    const log: string[] = [];
    await show(
      <>
        <Shelf titles={["Dune", "Emma"]} refuse={refuse} log={log} />
        <Toaster />
      </>,
    );
    await click(control("Finish", "button"));
    await click(control("Write", "button"));
    await fill("Your take", "Sand everywhere.");
    await click(control("Close", "button"));
    await settle(50);
    expect(said("Save refused: body")).toBe(1);
    expect((control("Your take") as HTMLTextAreaElement).value).toBe("Sand everywhere.");
    refuse.length = 0;
    await click(control("Close", "button"));
    expect(log).toEqual(["finish Dune", 'patch Dune {"body":"Sand everywhere."}']);
    expect(dialog()).toBeNull();
  });

  it("shows the day it was finished on, and a day picked there goes to the App's operation at once", async () => {
    const log: string[] = [];
    const yesterday = addDays(todayStr(), -1);
    await show(<Shelf titles={["Dune"]} log={log} />);
    await click(control("Finish", "button"));
    expect(pickerShows("Read", todayStr())).toBe(true);
    await pickDay("Read", yesterday);
    expect(log).toEqual(["finish Dune", `correct Dune ${yesterday}`]);
    expect(pickerShows("Read", yesterday)).toBe(true);
  });

  it("offers no day after today and no Clear: a finish always has a day", async () => {
    // Mid-month, so tomorrow is in the month shown. Only the clock's reading is faked: the helpers keep their real timers.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 2, 15, 12));
    try {
      await show(<Shelf titles={["Dune"]} />);
      await click(control("Finish", "button"));
      await click(datePicker("Read"));
      const tomorrow = document.querySelector<HTMLButtonElement>(`[role="gridcell"][data-day="${addDays(todayStr(), 1)}"] button`);
      expect(tomorrow).not.toBeNull();
      expect(tomorrow!.disabled).toBe(true);
      const panel = [...document.querySelectorAll('[data-slot="date-picker-panel"] button')].map((b) => b.textContent);
      expect(panel).not.toContain("Clear");
    } finally {
      vi.useRealTimers();
    }
  });

  it("a refused day shows under it, and the sheet keeps the day stored", async () => {
    await show(<Shelf titles={["Dune"]} refuse={["correct"]} />);
    await click(control("Finish", "button"));
    const before = datePicker("Read").getAttribute("aria-label");
    await pickDay("Read", addDays(todayStr(), -1));
    expect(document.querySelector('[role="alert"]')?.textContent).toBe("Read can't be before Started (Sun 20 Dec 2026).");
    expect(datePicker("Read").getAttribute("aria-label")).toBe(before);
    expect(dialog()).not.toBeNull();
  });

  it("a medium without a sheet finishes as its App does, with no sheet", async () => {
    const log: string[] = [];
    await show(<Shelf titles={["Hades", "Celeste"]} sheet={false} log={log} />);
    await click(control("Finish", "button"));
    expect(log).toEqual(["toast Hades"]);
    expect(dialog()).toBeNull();
    expect(heading()).toBe("Celeste");
  });
});

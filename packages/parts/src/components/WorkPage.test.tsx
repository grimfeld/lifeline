// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { ContentContainer } from "@lifeline/ui";
import { WorkPage } from "./WorkPage";
import type { StageEntry } from "./Stage";
import { click, control, datePicker, has, peekTests, pickDay, show } from "../testing";
import type { HistoryDay } from "./WorkPage";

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

describe("History (ADR 0142)", () => {
  function History({ dates }: { dates: HistoryDay[] }) {
    return <WorkPage work={{ id: "dune", title: "Dune" }} onPatch={() => {}} back={null} cover={null} fields={null} dates={dates} />;
  }

  it("a correctable day opens the calendar and hands the picked day to the App's operation; Added stays read-only", async () => {
    const correct = vi.fn();
    await show(<History dates={[{ label: "Added", value: "2026-11-01" }, { label: "Finished", value: "2026-11-10", correct }]} />);
    expect(has(/^Added, /, "button")).toBe(false);
    expect(document.body.textContent).toContain("2026-11-01");
    expect(datePicker("Finished").getAttribute("aria-label")).not.toContain("No date");
    await pickDay("Finished", "2026-11-05");
    expect(correct).toHaveBeenCalledWith("2026-11-05");
  });

  it("a correctable day that is missing reads No date and can be set; an empty read-only day is left out", async () => {
    const correct = vi.fn();
    await show(<History dates={[{ label: "Slotted", value: "" }, { label: "Started", value: "", correct }]} />);
    expect(document.body.textContent).not.toContain("Slotted");
    expect(control("Started, No date", "button").textContent).toContain("No date");
    await click(datePicker("Started"));
    await click(control("Today", "button"));
    expect(correct).toHaveBeenCalledOnce();
  });

  it("a correctable day can be cleared", async () => {
    const correct = vi.fn();
    await show(<History dates={[{ label: "Started", value: "2026-11-10", correct }]} />);
    await pickDay("Started", "");
    expect(correct).toHaveBeenCalledWith("");
  });

  it("a refusal shows under the field, and the stored day stays", async () => {
    const correct = vi.fn(() => {
      throw new Error("Finished can't be before Started (Tue 10 Nov 2026).");
    });
    await show(<History dates={[{ label: "Finished", value: "2026-11-10", correct }]} />);
    const before = datePicker("Finished").getAttribute("aria-label");
    await pickDay("Finished", "2026-11-05");
    const picker = datePicker("Finished");
    expect(picker.getAttribute("aria-invalid")).toBe("true");
    const message = document.getElementById(picker.getAttribute("aria-describedby") ?? "");
    expect(message?.textContent).toBe("Finished can't be before Started (Tue 10 Nov 2026).");
    expect(picker.getAttribute("aria-label")).toBe(before);
  });

  it("the refusal is announced to a screen reader", async () => {
    const correct = vi.fn(() => {
      throw new Error("Finished can't be before Started (Tue 10 Nov 2026).");
    });
    await show(<History dates={[{ label: "Finished", value: "2026-11-10", correct }]} />);
    await pickDay("Finished", "2026-11-05");
    expect(document.querySelector('[role="alert"]')?.textContent).toBe("Finished can't be before Started (Tue 10 Nov 2026).");
  });

  /** A Work page that moves to another work, or has its Started day moved, without being drawn anew (the Library's series list). */
  function Moving() {
    const [id, setId] = useState("dune");
    const [started, setStarted] = useState("2026-11-10");
    const refuse = () => {
      throw new Error("Finished can't be before Started.");
    };
    return (
      <>
        <button onClick={() => setId("arrival")}>Next work</button>
        <button onClick={() => setStarted("2026-11-01")}>Move Started</button>
        <WorkPage
          work={{ id, title: id }}
          onPatch={() => {}}
          back={null}
          cover={null}
          fields={null}
          dates={[
            { label: "Started", value: started, correct: () => {} },
            { label: "Finished", value: "2026-11-20", correct: refuse },
          ]}
        />
      </>
    );
  }

  it("a refusal goes once the page shows another work", async () => {
    await show(<Moving />);
    await pickDay("Finished", "2026-11-05");
    expect(document.body.textContent).toContain("Finished can't be before Started.");
    await click(control("Next work", "button"));
    expect(document.body.textContent).not.toContain("Finished can't be before Started.");
    expect(datePicker("Finished").getAttribute("aria-invalid")).toBeNull();
  });

  it("a refusal goes once a day it was judged against changes", async () => {
    await show(<Moving />);
    await pickDay("Finished", "2026-11-05");
    expect(document.body.textContent).toContain("Finished can't be before Started.");
    await click(control("Move Started", "button"));
    expect(document.body.textContent).not.toContain("Finished can't be before Started.");
  });

  it("on a phone a day shows without its weekday, so the whole day fits History's column; its name keeps the weekday", async () => {
    const dates = [{ label: "Finished", value: "2026-12-20", correct: () => {} }];
    const shown = () => datePicker("Finished").querySelector("span")?.textContent;
    // The runner's own locale names the weekday ("Sun", "dim."): CI reruns the tests in French.
    const weekday = new Date(2026, 11, 20).toLocaleDateString(undefined, { weekday: "short" });
    await show(<History dates={dates} />);
    expect(shown()).toContain(weekday);
    // jsdom lays nothing out: a content container measures 0 px wide, a phone's narrow layout.
    await show(
      <ContentContainer>
        <History dates={dates} />
      </ContentContainer>,
    );
    expect(shown()).not.toContain(weekday);
    expect(shown()).toMatch(/20/);
    expect(shown()).toMatch(/2026/);
    expect(datePicker("Finished").getAttribute("aria-label")).toContain(`Finished, ${weekday}`);
  });
});

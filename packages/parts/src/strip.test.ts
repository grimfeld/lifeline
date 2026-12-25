import { describe, expect, it } from "vitest";
import type { Group, Part, PartsHolder, PartsMedium } from "./domain";
import { runStrip } from "./tile";

/** The strip on a poster in progress (#809): one stretch per Season, as long as it is and filled as far as I am. */

const SERIES: PartsMedium = { numbering: "restart", part: "Episode", parts: "episodes", group: "Season", groups: "seasons", verb: "Watched", act: "Watch", abbrev: (g, n) => `S${g}E${n}` };
const work = (fields: Partial<PartsHolder> = {}): PartsHolder => ({ id: "w", type: "series", title: "", body: "", size: 0, partsTracked: true, ...fields }) as PartsHolder;
const group = (number: number, size: number): Group => ({ id: `g${number}`, type: "cinema_group", title: "", body: "", work: "w", number, name: "", size, firstPart: 0, liked: false, rating: 0 }) as Group;
const watched = (group: number, number: number): Part => ({ id: `p${group}-${number}`, type: "cinema_part", title: "", body: "", work: "w", group, number, name: "", readOn: "2026-12-01", liked: false, rating: 0 }) as Part;

describe("runStrip", () => {
  it("draws one stretch per Season, its length the Season's, filled by what is watched", () => {
    const strip = runStrip({ medium: SERIES, work: work({ caughtUpGroup: 1, caughtUpPart: 8 }), parts: [watched(2, 1), watched(2, 2)], groups: [group(1, 8), group(2, 10)] });
    expect(strip).toEqual([
      { size: 8, read: 8 },
      { size: 10, read: 2 },
    ]);
  });

  it("a series without Seasons is one stretch of its known run", () => {
    expect(runStrip({ medium: SERIES, work: work({ size: 1150, caughtUpPart: 1028 }), parts: [], groups: [] })).toEqual([{ size: 1150, read: 1028 }]);
  });

  it("nothing known of the run draws no strip", () => {
    expect(runStrip({ medium: SERIES, work: work(), parts: [], groups: [] })).toEqual([]);
  });
});

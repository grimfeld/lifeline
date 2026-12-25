import { describe, expect, it } from "vitest";
import { defaultOverview, overviewOf, type WorkspaceRecord } from "@lifeline/core";
import { NOW_CARDS } from "./nowCards";

/** What Now shows below the stage: its default, or the arrangement the Workspace made. */
const nowCards = (ws: Partial<WorkspaceRecord>) => overviewOf(ws as WorkspaceRecord, "culture", defaultOverview(NOW_CARDS));

describe("Now's Cards", () => {
  it("are what is waiting where nobody has arranged Now", () => {
    const { items, customised } = nowCards({});
    expect(items.map((i) => i.cardId)).toEqual(["library.nightstand", "cinema.want", "discotheque.want", "arcade.want"]);
    expect(customised).toBe(false);
  });

  it("stay as someone arranged them, the Cards the default dropped included", () => {
    const saved = [
      { instanceId: "default-0", cardId: "library.in-progress", title: "Reading", x: 0, y: 0, w: 6, h: 6 },
      { instanceId: "default-4", cardId: "museum.on-display", x: 0, y: 6, w: 12, h: 6 },
    ];
    expect(nowCards({ overviews: { culture: saved } })).toEqual({ items: saved, customised: true });
  });
});

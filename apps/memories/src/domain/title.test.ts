import { describe, expect, it } from "vitest";
import type { Memory } from "./types";
import { sameTitle } from "./title";

const m = (id: string, title: string, date: string, createdAt = "2026-01-01T00:00:00Z"): Memory => ({ id, type: "memories_memory", title, body: "", folder: "Memories", tags: [], createdAt, updatedAt: "", deleted: 0, date, about: [] });

describe("telling Memories with the same title apart", () => {
  it("counts them oldest first, the title trimmed and without regard to case", () => {
    const list = [m("late", "  Harbour ", "2024-06-01"), m("early", "harbour", "2020-05-01"), m("other", "Harbour lights", "2019-01-01")];
    expect(sameTitle(list, "early")).toEqual({ position: 1, count: 2 });
    expect(sameTitle(list, "late")).toEqual({ position: 2, count: 2 });
  });

  it("orders equal dates by when each was kept, then by id", () => {
    const list = [
      m("a", "Lunch", "2024-01-01", "2026-03-01T00:00:00Z"),
      m("c", "Lunch", "2024-01-01", "2026-02-01T00:00:00Z"),
      m("b", "Lunch", "2024-01-01", "2026-02-01T00:00:00Z"),
    ];
    expect(["b", "c", "a"].map((id) => sameTitle(list, id)?.position)).toEqual([1, 2, 3]);
  });

  it("gives nothing for a title no other Memory has", () => {
    expect(sameTitle([m("a", "Lunch", "2024-01-01"), m("b", "Dinner", "2024-01-01")], "a")).toBeNull();
  });

  it("gives nothing for a Memory that is not among them", () => {
    expect(sameTitle([m("a", "Lunch", "2024-01-01"), m("b", "Lunch", "2024-01-01")], "gone")).toBeNull();
  });
});

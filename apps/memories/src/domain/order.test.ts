import { describe, expect, it } from "vitest";
import type { Memory } from "./types";
import { beside, newestFirst } from "./order";

const m = (id: string, date: string, createdAt = "2026-01-01T00:00:00Z"): Memory => ({ id, type: "memories_memory", title: id, body: "", folder: "Memories", tags: [], createdAt, updatedAt: "", deleted: 0, date, about: [] });

describe("the Memories grid's order", () => {
  it("puts the newest date first, a later-kept Memory first on one date", () => {
    const list = [m("old", "2020-05-01"), m("new", "2026-06-14"), m("same-a", "2024-01-01", "2026-01-01T00:00:00Z"), m("same-b", "2024-01-01", "2026-02-01T00:00:00Z")];
    expect(newestFirst(list).map((x) => x.id)).toEqual(["new", "same-b", "same-a", "old"]);
  });

  it("is the foot's order turned round, Memories kept on the same day for one date included", () => {
    const list = [m("b", "2024-01-01"), m("c", "2024-01-01"), m("a", "2024-01-01")];
    const grid = newestFirst(list).map((x) => x.id);
    expect(grid).toEqual(["c", "b", "a"]);
    expect(beside(list, "b")).toEqual({ before: list[2], after: list[1] });
  });

  it("does not reorder what it was given", () => {
    const list = [m("a", "2020-01-01"), m("b", "2021-01-01")];
    newestFirst(list);
    expect(list.map((x) => x.id)).toEqual(["a", "b"]);
  });
});

describe("the Memory before and after one, by date", () => {
  const list = [m("late", "2026-06-14"), m("b", "2024-01-01", "2026-02-01T00:00:00Z"), m("first", "2020-05-01"), m("a", "2024-01-01", "2026-01-01T00:00:00Z")];

  it("steps to the earlier and later Memory by date", () => {
    expect(beside(list, "a")).toEqual({ before: list[2], after: list[1] });
  });

  it("orders equal dates by when kept, then by id", () => {
    expect(beside(list, "b")).toEqual({ before: list[3], after: list[0] });
    const twins = [m("y", "2024-01-01"), m("x", "2024-01-01")];
    expect(beside(twins, "x")).toEqual({ before: undefined, after: twins[0] });
  });

  it("has none before the oldest, none after the newest", () => {
    expect(beside(list, "first").before).toBeUndefined();
    expect(beside(list, "late").after).toBeUndefined();
  });

  it("has neither for a Memory not in the list", () => {
    expect(beside(list, "gone")).toEqual({ before: undefined, after: undefined });
  });
});

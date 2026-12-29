import { describe, expect, it } from "vitest";
import { pickRandom } from "./random";

describe("pickRandom", () => {
  it("never repeats when the pool has more than one", () => {
    const pool = [{ id: "1" }, { id: "2" }];
    for (let i = 0; i < 20; i++) expect(pickRandom(pool, "1")?.id).toBe("2");
    expect(pickRandom([{ id: "1" }], "1")?.id).toBe("1");
    expect(pickRandom([], "1")).toBeUndefined();
  });
});

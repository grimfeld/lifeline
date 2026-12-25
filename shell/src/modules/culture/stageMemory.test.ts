// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { chosenOnStage, rememberChosen, rememberFolded, stageFolded } from "./stageMemory";

/** Culture's stage remembers, per device and per Workspace, the work last chosen and whether it is folded (ADR 0140): localStorage, never synced. */
beforeEach(() => localStorage.clear());

describe("the work last chosen", () => {
  it("is nothing until one is chosen, then that one", () => {
    expect(chosenOnStage("home")).toBeNull();
    rememberChosen("home", "w1");
    expect(chosenOnStage("home")).toBe("w1");
  });
  it("is kept apart for each Workspace", () => {
    rememberChosen("home", "w1");
    rememberChosen("work", "w2");
    expect(chosenOnStage("home")).toBe("w1");
    expect(chosenOnStage("work")).toBe("w2");
    expect(chosenOnStage("")).toBeNull();
  });
});

describe("folding", () => {
  it("is unfolded until folded, and stays so after a reload", () => {
    expect(stageFolded("home")).toBe(false);
    rememberFolded("home", true);
    expect(stageFolded("home")).toBe(true);
    expect(stageFolded("work")).toBe(false);
    rememberFolded("home", false);
    expect(stageFolded("home")).toBe(false);
  });
});

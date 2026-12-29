import { describe, expect, it } from "vitest";
import { isOwnDaylog } from "./ownDaylog";

/** Which daylog blocks a Day's page leaves out (ADR 0144): the plain one of its own date only. */
describe("isOwnDaylog", () => {
  const day = "2026-10-03";
  it("leaves out a plain block on its Day", () => expect(isOwnDaylog("", day)).toBe(true));
  it("leaves out a block naming the Day's own date", () => expect(isOwnDaylog(`date: ${day}`, day)).toBe(true));
  it("draws a block naming another date", () => expect(isOwnDaylog("date: 2026-10-02", day)).toBe(false));
  it("draws a block naming some Apps", () => expect(isOwnDaylog("apps: tasks, chores", day)).toBe(false));
  it("draws every block outside a Day", () => expect(isOwnDaylog("", null)).toBe(false));
});

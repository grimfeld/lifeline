import { describe, expect, it } from "vitest";
import { calendarKindOf, heldKinds, shownOnCalendar } from "./calendarKinds";

// Which kind of item a Calendar row is, from what the data already says: the
// App that owns it, and its `marker`, `occasion`, `background` and `source`.

describe("the kind of an item on the Calendar", () => {
  it("names work by its App: a Task, a Chore", () => {
    expect(calendarKindOf({ appId: "tasks" })).toBe("task");
    expect(calendarKindOf({ appId: "chores" })).toBe("chore");
  });

  it("names a Calendar App item an Event, and a Workout's a Session", () => {
    expect(calendarKindOf({ appId: "calendar" })).toBe("event");
    expect(calendarKindOf({ appId: "workout" })).toBe("session");
  });

  it("names a marker a Deadline, or an Occasion when it is one", () => {
    expect(calendarKindOf({ appId: "projects", marker: true })).toBe("deadline");
    expect(calendarKindOf({ appId: "contacts", marker: true, occasion: true })).toBe("occasion");
  });

  it("names an item with a source a subscription's", () => {
    expect(calendarKindOf({ appId: "sources", source: "Holidays" })).toBe("subscription");
  });

  it("gives a Time blocker no kind: it always shows", () => {
    expect(calendarKindOf({ appId: "calendar", background: true })).toBeNull();
  });

  it("gives an App it doesn't know no kind, so nothing can hide it", () => {
    expect(calendarKindOf({ appId: "someday" })).toBeNull();
  });
});

describe("the kinds a Workspace can hold", () => {
  const apps = [{ id: "calendar" }, { id: "tasks", module: "tasks" }, { id: "chores", module: "house" }, { id: "workout", module: "progress" }];

  it("lists a kind whose App's Module the Workspace takes, and the Calendar's Events always", () => {
    expect(heldKinds(apps, ["house"])).toEqual(["event", "chore"]);
    expect(heldKinds(apps, ["tasks", "progress", "house"])).toEqual(["event", "task", "chore", "session"]);
  });

  it("leaves out a kind whose App isn't there", () => {
    expect(heldKinds(apps, ["people"])).toEqual(["event"]);
  });
});

describe("what hidden kinds leave on the Calendar", () => {
  const everyKind = ["event", "task", "chore", "deadline", "occasion", "session", "subscription"] as const;

  it("hides an item of a hidden kind and keeps the others", () => {
    expect(shownOnCalendar({ appId: "chores" }, ["chore"])).toBe(false);
    expect(shownOnCalendar({ appId: "tasks" }, ["chore"])).toBe(true);
    expect(shownOnCalendar({ appId: "contacts", marker: true, occasion: true }, ["deadline"])).toBe(true);
  });

  it("keeps a Time blocker whatever is hidden", () => {
    expect(shownOnCalendar({ appId: "calendar", background: true }, everyKind)).toBe(true);
  });

  it("keeps everything when nothing is hidden", () => {
    expect(shownOnCalendar({ appId: "sources", source: "Holidays" }, undefined)).toBe(true);
  });
});

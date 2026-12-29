import { describe, expect, it } from "vitest";
import { isMarginKey, marginShown, marginTab, marginTabs, marginToggleName, storeMargin, withUnlinked } from "./margin";

/** A Storage stand-in: the two calls the margin makes. */
function memory(): Pick<Storage, "getItem" | "setItem"> {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) };
}

const key = (over: Partial<KeyboardEvent>) => ({ key: "\\", metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, defaultPrevented: false, ...over });

describe("the margin's choice, kept on this device", () => {
  it("is shown until hidden", () => {
    expect(marginShown(memory())).toBe(true);
  });

  it("stays hidden once hidden, and shown again once shown", () => {
    const s = memory();
    storeMargin(s, false);
    expect(marginShown(s)).toBe(false);
    storeMargin(s, true);
    expect(marginShown(s)).toBe(true);
  });

  it("is shown when the device keeps nothing (storage refused)", () => {
    const refused = { getItem: () => { throw new Error("denied"); }, setItem: () => { throw new Error("denied"); } };
    expect(marginShown(refused)).toBe(true);
    expect(() => storeMargin(refused, false)).not.toThrow();
  });
});

describe("Ctrl+\\ (⌘\\ on a Mac)", () => {
  it("is Ctrl+\\ off a Mac and ⌘\\ on one", () => {
    expect(isMarginKey(key({ ctrlKey: true }), false)).toBe(true);
    expect(isMarginKey(key({ metaKey: true }), true)).toBe(true);
  });

  it("is not the bare key, another modifier, nor a key something nearer took", () => {
    expect(isMarginKey(key({}), false)).toBe(false);
    expect(isMarginKey(key({ ctrlKey: true, shiftKey: true }), false)).toBe(false);
    expect(isMarginKey(key({ ctrlKey: true }), true)).toBe(false);
    expect(isMarginKey(key({ ctrlKey: true, defaultPrevented: true }), false)).toBe(false);
    expect(isMarginKey(key({ ctrlKey: true, key: "|" }), false)).toBe(false);
  });
});

describe("the margin's button at the desk", () => {
  it("is Hide margin while shown, uncounted", () => {
    expect(marginToggleName(true, 3)).toBe("Hide margin");
  });

  it("is Show margin while hidden, counting the names not linked", () => {
    expect(marginToggleName(false, 0)).toBe("Show margin");
    expect(marginToggleName(false, 2)).toBe("Show margin, 2 unlinked");
  });
});

describe("the margin's Sheet, below the desk's width", () => {
  it("has the four tabs in the margin's order on a Day, Links first", () => {
    expect(marginTabs(true)).toEqual(["links", "calendar", "reviews", "on-this-day"]);
  });

  it("has no Links on a date with no Day: nothing to link from", () => {
    expect(marginTabs(false)).toEqual(["calendar", "reviews", "on-this-day"]);
  });

  it("keeps the tab picked while the date has it", () => {
    expect(marginTab(true, "reviews")).toBe("reviews");
    expect(marginTab(false, "on-this-day")).toBe("on-this-day");
  });

  it("falls back from Links to the calendar on a date with no Day", () => {
    expect(marginTab(false, "links")).toBe("calendar");
    expect(marginTab(true, "links")).toBe("links");
  });

  it("ends with Reports beside a review, in the column's order, with Links only once its review is started", () => {
    expect(marginTabs(true, "period")).toEqual(["links", "calendar", "reviews", "on-this-day", "reports"]);
    expect(marginTabs(false, "period")).toEqual(["calendar", "reviews", "on-this-day", "reports"]);
  });

  it("has no Reports beside a Day, and keeps a review's Reports picked from one review to the next", () => {
    expect(marginTabs(true, "day")).not.toContain("reports");
    expect(marginTab(true, "reports")).toBe("links");
    expect(marginTab(false, "reports", "period")).toBe("reports");
  });
});

describe("a name counting the Day's names not linked", () => {
  it("is the name alone when none is left to link", () => {
    expect(withUnlinked("Margin", 0)).toBe("Margin");
    expect(withUnlinked("Links", 0)).toBe("Links");
  });

  it("adds the count after the name", () => {
    expect(withUnlinked("Margin", 2)).toBe("Margin, 2 unlinked");
    expect(withUnlinked("Show margin", 1)).toBe("Show margin, 1 unlinked");
    expect(withUnlinked("Links", 3)).toBe("Links, 3 unlinked");
  });
});

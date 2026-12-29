import { describe, expect, it } from "vitest";
import { currentReviews, reviewShelf, writtenReviews } from "./reviews";
import type { PeriodKind } from "./periods";
import { DAILY_TEMPLATE } from "./types";

const day = (title: string, body: string) => ({ type: "daily", title, body });
const review = (type: string, title: string, body: string) => ({ type, title, body });

// A Wednesday: Week 42 of 2026 runs Monday 12 to Sunday 18 October.
const TODAY = "2026-10-14";

/** The whole of a short shelf: a page longer than any these cases reach. */
const rows = (kind: PeriodKind, notes: Parameters<typeof reviewShelf>[2]) => reviewShelf(kind, TODAY, notes, 100).rows;

describe("reviewShelf", () => {
  it("lists the past stretches newest first, from the one before the current back to the earliest written Day's", () => {
    const notes = [day("2026-09-30", "Rain."), day("2026-10-13", "Today-ish.")];
    expect(rows("week", notes).map((r) => r.key)).toEqual(["2026-W41", "2026-W40"]);
    expect(rows("month", notes).map((r) => r.key)).toEqual(["2026-09"]);
    expect(rows("quarter", notes).map((r) => r.key)).toEqual(["2026-Q3"]);
    expect(rows("year", notes)).toEqual([]);
  });

  it("reaches back to the earliest review of the kind too, when it is older than every written Day", () => {
    const notes = [day("2026-09-30", "Rain."), review("month", "2026-06", "June was long.")];
    expect(rows("month", notes).map((r) => r.key)).toEqual(["2026-09", "2026-08", "2026-07", "2026-06"]);
  });

  it("is empty with nothing written and no review yet; a Day holding only its Template reaches back nowhere", () => {
    expect(rows("week", [])).toEqual([]);
    expect(rows("week", [day("2026-01-05", DAILY_TEMPLATE)])).toEqual([]);
  });

  it("gives a written review its opening words, and an unwritten one how many written Days it can draw on", () => {
    const notes = [
      day("2026-10-05", "Monday."),
      day("2026-10-06", DAILY_TEMPLATE), // made, never written: not drawn on
      day("2026-10-07", "Wednesday."),
      day("2026-09-30", "Rain."),
      review("week", "2026-W40", "## How the week went\nA calm week."),
    ];
    expect(rows("week", notes)).toEqual([
      { key: "2026-W41", label: "Week 41, 2026", written: false, words: "", days: 2 },
      { key: "2026-W40", label: "Week 40, 2026", written: true, words: "A calm week.", days: 1 },
    ]);
  });

  it("counts a review holding only its Template's headings as not written", () => {
    const notes = [day("2026-10-07", "Wednesday."), review("week", "2026-W41", "## How the week went\n\n## Next week\n")];
    expect(rows("week", notes)[0]).toMatchObject({ key: "2026-W41", written: false, days: 1 });
  });

  it("ignores reviews and Days ahead of today, and reviews of another kind", () => {
    const notes = [day("2026-10-07", "Wednesday."), day("2027-01-04", "Ahead."), review("week", "2027-W01", "Ahead."), review("month", "2020-01", "Old month.")];
    expect(rows("week", notes).map((r) => r.key)).toEqual(["2026-W41"]);
  });
});

describe("reviewShelf's pages", () => {
  const notes = [day("2026-09-16", "Rain.")]; // Week 38: the shelf is W41 back to W38

  it("holds at most `limit` rows, newest first, and says whether older ones exist", () => {
    expect(reviewShelf("week", TODAY, notes, 3)).toMatchObject({ rows: [{ key: "2026-W41" }, { key: "2026-W40" }, { key: "2026-W39" }], more: true });
  });

  it("says no older ones exist when the page ends on the earliest stretch or goes past it", () => {
    for (const limit of [4, 12]) {
      const shelf = reviewShelf("week", TODAY, notes, limit);
      expect(shelf.rows.map((r) => r.key)).toEqual(["2026-W41", "2026-W40", "2026-W39", "2026-W38"]);
      expect(shelf.more).toBe(false);
    }
  });
});

describe("reviewShelf with a Day dated before the year 1000", () => {
  // A mistyped year or an import: no stretch is titled that far back.
  const stray = [day("0999-05-01", "Old."), day("0202-10-14", "Older.")];

  it("skips it when choosing how far back to reach", () => {
    const notes = [...stray, day("2026-09-30", "Rain.")];
    expect(rows("week", notes).map((r) => r.key)).toEqual(["2026-W41", "2026-W40"]);
    expect(rows("year", notes)).toEqual([]);
    expect(rows("week", stray)).toEqual([]);
  });

  it("reaches back to a Day in the first year a stretch can be titled, and no further", () => {
    const notes = [...stray, day("1000-01-02", "First.")];
    // Asked from just after it, so the whole shelf is a few rows.
    expect(reviewShelf("week", "1000-01-20", notes, 12).rows.map((r) => r.key)).toEqual(["1000-W03", "1000-W02", "1000-W01"]);
    expect(reviewShelf("year", "1002-06-01", notes, 12)).toMatchObject({ rows: [{ key: "1001" }, { key: "1000", days: 1 }], more: false });
  });

  it("builds only the page asked for from today, saying older ones exist", () => {
    const shelf = reviewShelf("week", TODAY, [day("1000-01-02", "First.")], 12);
    expect(shelf.rows).toHaveLength(12);
    expect(shelf.rows[0]).toMatchObject({ key: "2026-W41" });
    expect(shelf.more).toBe(true);
  });
});

describe("writtenReviews", () => {
  it("holds the reviews with words of their own, by title: not one holding only its Template's headings, nor a Day", () => {
    const notes = [review("week", "2026-W41", "## How the week went\nCalm."), review("week", "2026-W42", "## How the week went\n"), review("year", "2025", "Good."), day("2026-10-07", "Wednesday.")];
    expect([...writtenReviews(notes)]).toEqual(["2026-W41", "2025"]);
  });
});

describe("currentReviews", () => {
  it("gives this week, month, quarter and year with the days left after today and their opening words", () => {
    const notes = [review("week", "2026-W42", "## How the week went\nBusy so far."), review("year", "2026", "## What mattered\n")];
    expect(currentReviews(TODAY, notes)).toEqual([
      { kind: "week", key: "2026-W42", label: "Week 42, 2026", daysLeft: 4, written: true, words: "Busy so far." },
      { kind: "month", key: "2026-10", label: expect.stringContaining("2026"), daysLeft: 17, written: false, words: "" },
      { kind: "quarter", key: "2026-Q4", label: "Q4 2026", daysLeft: 78, written: false, words: "" },
      { kind: "year", key: "2026", label: "2026", daysLeft: 78, written: false, words: "" },
    ]);
  });

  it("has no days left on a stretch's last day", () => {
    expect(currentReviews("2026-12-31", []).map((r) => r.daysLeft)).toEqual([3, 0, 0, 0]);
  });
});

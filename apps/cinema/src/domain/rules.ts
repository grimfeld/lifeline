import { todayStr, type DateStr } from "@lifeline/core";
import { correctWorkDay } from "@lifeline/parts";
import { RATING_MAX, type Work } from "./types";

/** A partial change to an item. Transitions return patches, never whole records. */
export type Patch = Partial<Omit<Work, "id" | "updatedAt" | "deleted">>;

// --- transitions (pure, patch-returning) ---------------------------------

export const start = (today = todayStr()): Patch => ({ engagement: "IN_PROGRESS", startedOn: today });
export const finish = (today = todayStr()): Patch => ({ engagement: "DONE", finishedOn: today });
export const abandon = (): Patch => ({ engagement: "ABANDONED" });

/**
 * Undo Done (ADR 0035): back to Watching when it had been started, else to
 * the To… shelf. Only the finished day is cleared — Marks and Review stay.
 */
export const unfinish = (): Patch => ({ engagement: "UNSTARTED", finishedOn: "" });
/** Watching again after Done: the started day kept, the finished day cleared. */
export const resume = (): Patch => ({ engagement: "IN_PROGRESS", finishedOn: "" });
export const toggleDone = (item: Work, today = todayStr()): Patch => (item.engagement === "DONE" ? (item.startedOn ? resume() : unfinish()) : finish(today));

// --- correcting a day (ADR 0142) --------------------------------------------

/** The days a film or series can have corrected: no Acquisition in the Cinema. */
export type CinemaDay = "startedOn" | "finishedOn";
export const CINEMA_DAYS: CinemaDay[] = ["startedOn", "finishedOn"];

/**
 * Correct (or clear, "") the Started or Finished day, as the Parts kit's shared
 * rule allows: only the day moves, never the Shelf, Marks or Review. Throws the
 * rule's refusal, naming the other day.
 */
export const correctDay = (item: Work, field: CinemaDay, day: DateStr, today = todayStr()): Patch => correctWorkDay(item, field, day, today);

// --- marks (ADR 0035) ------------------------------------------------------

export const toggleLiked = (item: Work): Patch => ({ liked: !item.liked });

/** Whole stars; the current star again clears; anything out of range is unrated. */
export const rate = (item: Work, stars: number): Patch => {
  const n = Math.round(stars);
  return { rating: n === item.rating || n < 1 || n > RATING_MAX ? 0 : n };
};

export const setReview = (body: string): Patch => ({ body: body.trim() });

/** The star row is offered once the work is not merely To watch — or as soon as it carries a rating. */
export const showsRating = (item: Work): boolean => item.rating > 0 || item.engagement !== "UNSTARTED";

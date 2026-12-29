import { useState } from "react";

/*
 * Where the Journal opens (spec #903): what opening the Journal from the Hub
 * (`/module/journal`) shows. Today's Day at first, where it was left off, or
 * this month's review. Kept in localStorage per Workspace, never synced: the
 * phone and the desk each keep their own, as Culture's stage does (ADR 0140).
 * Open today and links to a date go to their own addresses and never ask it.
 */

export type JournalOpening = "today" | "left-off" | "month";

export const JOURNAL_OPENINGS: readonly JournalOpening[] = ["today", "left-off", "month"];

const TODAY = "/app/journal";
const MONTH = "/app/journal/p/month";

const key = (workspaceId: string, what: "opens" | "left-off") => `lifeline:journal-${what}:${workspaceId || "default"}`;

function read(k: string): string | null {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
}

/** The choice for this Workspace on this device; today's Day until another is chosen. */
export function journalOpening(workspaceId: string): JournalOpening {
  const saved = read(key(workspaceId, "opens"));
  return JOURNAL_OPENINGS.find((o) => o === saved) ?? "today";
}

/** Keeps the choice; throws when it can't be kept, leaving the one before. */
export function saveJournalOpening(workspaceId: string, choice: JournalOpening): void {
  localStorage.setItem(key(workspaceId, "opens"), choice);
}

/**
 * Notes a Journal address as where it was left off. The Module's own address
 * only leads on, and Settings is not a place to come back to, so neither counts.
 */
export function rememberJournalPlace(workspaceId: string, path: string): void {
  const pathname = path.replace(/[?#].*$/, "").replace(/\/+$/, "");
  if (pathname === "/module/journal" || pathname === "/module/journal/settings") return;
  try {
    localStorage.setItem(key(workspaceId, "left-off"), path);
  } catch {
    /* private mode: it opens on today's Day instead */
  }
}

/** The address opening the Journal from the Hub leads to, in this Workspace on this device. */
export function whereTheJournalOpens(workspaceId: string): string {
  switch (journalOpening(workspaceId)) {
    case "month":
      return MONTH;
    case "left-off":
      return read(key(workspaceId, "left-off")) || TODAY;
    default:
      return TODAY;
  }
}

/** The choice, read once per Workspace; `choose` keeps it, and throws (changing nothing) when it can't. */
export function useJournalOpening(workspaceId: string) {
  const [state, setState] = useState(() => ({ workspaceId, choice: journalOpening(workspaceId) }));
  const now = state.workspaceId === workspaceId ? state : { workspaceId, choice: journalOpening(workspaceId) };
  if (now !== state) setState(now);
  return {
    choice: now.choice,
    choose(choice: JournalOpening) {
      saveJournalOpening(workspaceId, choice);
      setState({ workspaceId, choice });
    },
  };
}

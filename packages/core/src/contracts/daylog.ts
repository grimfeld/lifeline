import type { ComponentType } from "react";
import type { DateStr } from "../dates";
import type { CommandDialogProps } from "../manifest";
import type { TimeStr } from "./timed";
import { appById, daylogProviders } from "../registry";
import { matchesTagFilter, type TagFilter } from "../tags";
import { useTagFilter } from "./tagfilter";

/**
 * The Daylog Contract (ADR 0009): an App reports what *happened* on a day —
 * completed tasks, chore completions, logged entries, media started or
 * finished, events. Rendered live wherever a Daylog block appears; never
 * written into a note's text.
 */
export interface DaylogItem {
  /** `${appId}/${something}` — unique across Apps for the day. */
  key: string;
  appId: string;
  itemId?: string;
  /** Verb-first: "Completed", "Done", "Logged", "Started", "Finished", "Event"… */
  kind: string;
  title: string;
  subtitle?: string;
  /** "HH:MM" when the fact has a time; null/undefined otherwise. Sorted first when present. */
  time?: TimeStr | null;
  href?: string;
  /** Tags of the entity the fact is about (ADR 0014). */
  tags?: string[];
}

export interface DaylogProvider {
  appId: string;
  /** React hook. Live facts for one day. */
  useItems(date: DateStr): DaylogItem[];
  /**
   * Optional (ADR 0144): React hook. The App's day marks for each date from
   * `from` to `to`, both included, live. A date it has nothing to say about is
   * left out of the map. Read for a stretch at once, as a year of days needs.
   */
  useDayMarks?(from: DateStr, to: DateStr): ReadonlyMap<DateStr, DayMark>;
}

/**
 * A day mark (CONTEXT.md, ADR 0144): what one App says of a whole date, in a
 * word and a colour, and what opens it there. Mood's is the Day's Mood.
 */
export interface DayMark {
  /** What it reads as: "😄 Great", or the App's own name when the date holds nothing yet. */
  label: string;
  /** A CSS colour for the date; absent when the date holds nothing yet. */
  color?: string;
  /** Where it stands among the App's marks, lowest first, for a legend: a Mood's level. */
  order?: number;
  /** What tapping it opens: the App's own dialog, holding `initial` (the date, most often). */
  open: { dialog: ComponentType<CommandDialogProps>; initial?: Record<string, unknown> };
}

export interface SurfaceDayMark extends DayMark {
  appId: string;
}

export interface SurfaceDaylogItem extends DaylogItem {
  color?: string;
}

/** Read side: every provider's facts for the day, timed first, coloured per App. */
export function useDaylog(date: DateStr, apps?: string[], opts?: { tags?: TagFilter }): SurfaceDaylogItem[] {
  const ambient = useTagFilter();
  const filter = opts?.tags ?? ambient;
  const providers = daylogProviders();
  // Hook order is stable: the provider list is fixed at compile time (ADR 0003).
  const per = providers.map((p) => ({
    provider: p,
    items: p.useItems(date),
  }));
  const out: SurfaceDaylogItem[] = [];
  for (const { provider, items } of per) {
    if (apps && apps.length > 0 && !apps.includes(provider.appId)) continue;
    const color = appById(provider.appId)?.color;
    for (const item of items) if (matchesTagFilter(item.tags, filter)) out.push({ ...item, color });
  }
  return out.sort((a, b) => {
    if (a.time && b.time) return a.time.localeCompare(b.time) || a.title.localeCompare(b.title);
    if (a.time) return -1;
    if (b.time) return 1;
    return a.appId.localeCompare(b.appId) || a.title.localeCompare(b.title);
  });
}

/**
 * Read side of the day mark (ADR 0144): each date's mark from `from` to `to`,
 * from the first App (in registry order) that marks it. Empty when no App
 * offers one. Calls only the providers' hooks, in a fixed order (ADR 0003).
 */
export function useDayMarks(from: DateStr, to: DateStr): Map<DateStr, SurfaceDayMark> {
  const out = new Map<DateStr, SurfaceDayMark>();
  for (const provider of daylogProviders()) {
    if (!provider.useDayMarks) continue;
    for (const [date, mark] of provider.useDayMarks(from, to)) {
      if (!out.has(date)) out.set(date, { ...mark, appId: provider.appId });
    }
  }
  return out;
}

/** One date's day mark, or null. */
export function useDayMark(date: DateStr): SurfaceDayMark | null {
  return useDayMarks(date, date).get(date) ?? null;
}

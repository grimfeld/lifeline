/**
 * The kinds of item the general Calendar can hide, one switch each in its
 * Filter. A kind comes from what the data already says: the App that owns the
 * item, then its `marker`, `occasion`, `background` and `source` (the
 * connector's agenda sorts the same way). Time blockers have no kind: they
 * always show, so nobody plans over them.
 */
export type CalendarKind = "event" | "task" | "chore" | "deadline" | "occasion" | "session" | "subscription";

/** Each kind, in Filter's order, with the App whose items it holds. */
export const CALENDAR_KINDS: readonly { id: CalendarKind; title: string; appId: string }[] = [
  { id: "event", title: "Events", appId: "calendar" },
  { id: "task", title: "Tasks", appId: "tasks" },
  { id: "chore", title: "Chores", appId: "chores" },
  { id: "deadline", title: "Deadlines and Milestones", appId: "projects" },
  { id: "occasion", title: "Occasions", appId: "contacts" },
  { id: "session", title: "Workout Sessions", appId: "workout" },
  { id: "subscription", title: "Subscriptions", appId: "sources" },
];

export function isCalendarKind(v: unknown): v is CalendarKind {
  return CALENDAR_KINDS.some((k) => k.id === v);
}

/** What a Calendar row says about itself: a Timed item's or a work item's. */
export interface KindedItem {
  appId: string;
  background?: boolean;
  marker?: boolean;
  occasion?: boolean;
  source?: string;
}

const BY_APP: Record<string, CalendarKind> = { calendar: "event", tasks: "task", chores: "chore", workout: "session" };

/** Which kind an item is; null for a Time blocker, or an App no kind holds: those always show. */
export function calendarKindOf(item: KindedItem): CalendarKind | null {
  if (item.background) return null;
  if (item.marker) return item.occasion ? "occasion" : "deadline";
  if (item.source) return "subscription";
  return BY_APP[item.appId] ?? null;
}

/**
 * The kinds Filter lists in a Workspace: each whose App is registered and
 * either belongs to no Module (the Calendar App's Events) or to one the
 * Workspace takes. A Workspace without Progress lists no Workout Sessions.
 */
export function heldKinds(apps: readonly { id: string; module?: string }[], modules: readonly string[]): CalendarKind[] {
  return CALENDAR_KINDS.filter((k) => {
    const app = apps.find((a) => a.id === k.appId);
    return !!app && (!app.module || modules.includes(app.module));
  }).map((k) => k.id);
}

/** Whether an item shows while `hidden` kinds are switched off: a Time blocker, or an item of no kind, always does. */
export function shownOnCalendar(item: KindedItem, hidden: readonly CalendarKind[] | undefined): boolean {
  if (!hidden?.length) return true;
  const kind = calendarKindOf(item);
  return kind === null || !hidden.includes(kind);
}

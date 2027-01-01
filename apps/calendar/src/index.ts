import { EVENT_AT_FIELD, EVENTS_PATH, formatHuman, PERSON_TYPE, PLACE_TYPE, type AppManifest, type DocumentTypeDef } from "@lifeline/core";
import { lazyChunk } from "@lifeline/ui";
import { Ban, CalendarClock, LayoutTemplate } from "lucide-react";
import { EventDialog } from "./components/EventDialog";
import { EventPeek } from "./components/EventPeek";
import { BlockerAttachment } from "./components/BlockerAttachment";
import { UpcomingEventsCard } from "./cards/UpcomingEventsCard";
import { NextEventsCard, nextEventsSettings, nextEventsTitle } from "./cards/NextEventsCard";
import { CountdownCard, countdownSettings, useCountdownTitle } from "./cards/CountdownCard";
import { calendarCommands, useTemplateCommands } from "./commands";
import { calendarTimed, APP_ID } from "./timed";
import { calendarDaylog } from "./daylog";
import { attachedBlockersOf, removeAttachedBlockers } from "./data/attached";
import { BLOCKER_SIDES, SIDE_LABELS } from "./domain/attached";
import { describeBlocker } from "./domain/blockers";
import { describeTemplate, durationOf, formatDuration } from "./domain/templates";
import {
  BLOCKER_TEMPLATE_TYPE,
  EVENT_TEMPLATE_TYPE,
  EVENT_TYPE,
  EVENTS,
  EVENTS_HREF,
  BLOCKERS_HREF,
  TEMPLATES_HREF,
  TIME_BLOCKER_TYPE,
  type BlockerTemplate,
  type Event,
  type EventTemplate,
  type TimeBlocker,
} from "./domain/types";

// Screens load on first visit (ADR 0099); the rest of the manifest stays eager.
const EventsScreen = lazyChunk(() => import("./screens/EventsScreen").then((m) => ({ default: m.EventsScreen })));

/** The `event` Document type (ADR 0019): structured, no body; time fields are guarded (moves go through the Timed hooks). */
const eventType: DocumentTypeDef = {
  id: EVENT_TYPE,
  label: "Events",
  icon: CalendarClock,
  titleRule: "name",
  body: "none",
  fields: [
    { key: "date", label: "Day", kind: "date", required: true, guarded: true, column: true },
    { key: "endDate", label: "End day", kind: "date", guarded: true },
    { key: "start", label: "Start", kind: "text", guarded: true, column: true },
    { key: "end", label: "End", kind: "text", guarded: true, column: true },
    { key: "notes", label: "Notes", kind: "longtext" },
    // A People field (CONTEXT.md): linked through Core's Person type, so the Calendar never imports Contacts.
    { key: "with", label: "With", kind: "links", linkType: PERSON_TYPE },
    // At (ADR 0128): one Place, or one Person meaning their home — through Core's types, so the Calendar imports neither Atlas nor Contacts.
    { key: EVENT_AT_FIELD, label: "At", kind: "link", linkType: [PLACE_TYPE, PERSON_TYPE] },
  ],
  indexes: ["date"],
  // "Dinner with [[Marc]]" in its Notes links Marc (ADR 0112): the Event counts as Seen.
  linkingText: ["notes"],
  linkable: { subtitle: (d) => formatHuman((d as Event).date) },
  // On the map where it is At (ADR 0122): Core stands it at the Place's or the Person's main Pin, so the Calendar reads no address.
  locatableVia: EVENT_AT_FIELD,
  href: () => EVENTS_HREF,
  order: 30,
  // Edited where it is peeked (ADR 0085): its day and times through the App's own controls.
  peekEdit: EventPeek,
  // Its attached blockers live and die with it, and move with it between Workspaces (ADR 0045, ADR 0060; #519).
  onDelete: (d) => removeAttachedBlockers(d.id),
  followers: async (d) => (await attachedBlockersOf(d.id)).map((b) => b.id),
  builtIn: true,
};

/** The `event_template` Document type (ADR 0027): the shape of an Event, on no day of its own. */
const eventTemplateType: DocumentTypeDef = {
  id: EVENT_TEMPLATE_TYPE,
  label: "Event templates",
  icon: LayoutTemplate,
  titleRule: "name",
  body: "none",
  fields: [
    { key: "allDay", label: "All day", kind: "boolean", column: true },
    { key: "durationMin", label: "Length (min)", kind: "number", column: true },
    { key: "defaultStart", label: "Usual start", kind: "text", column: true },
    { key: "notes", label: "Notes", kind: "longtext" },
  ],
  linkable: { subtitle: (d) => describeTemplate(d as EventTemplate) },
  href: () => TEMPLATES_HREF,
  order: 31,
  builtIn: true,
};

/** The `time_blocker` Document type (ADR 0027/0029): a weekly rule or a one-off band, guarded because the App owns what a band means. */
const timeBlockerType: DocumentTypeDef = {
  id: TIME_BLOCKER_TYPE,
  label: "Time blockers",
  icon: Ban,
  titleRule: "name",
  body: "none",
  fields: [
    { key: "date", label: "Day (one-off)", kind: "date", guarded: true, column: true },
    { key: "weekdays", label: "Weekdays", kind: "list", guarded: true },
    { key: "endDate", label: "End day (one-off)", kind: "date", guarded: true },
    { key: "start", label: "Start", kind: "text", guarded: true, column: true },
    { key: "end", label: "End", kind: "text", guarded: true, column: true },
    { key: "active", label: "On", kind: "boolean", column: true },
    { key: "color", label: "Colour", kind: "text" },
    // An attached blocker (CONTEXT.md, #497): the Event it follows and the edge it is held to. Set by attaching only, and
    // hidden from Bases and the Vault: a link to a gone Event reads as detached, which only the Calendar can tell (#519).
    // Still a Link field, so the Event's Backlinks and the Graph list its bands (ADR 0119).
    { key: "attachedTo", label: "Attached to", kind: "link", linkType: EVENT_TYPE, guarded: true, hidden: true },
    { key: "side", label: "Side", kind: "select", guarded: true, hidden: true, options: BLOCKER_SIDES.map((side) => ({ value: side, label: SIDE_LABELS[side] })) },
  ],
  indexes: ["date"],
  linkable: { subtitle: (d) => describeBlocker(d as TimeBlocker) },
  // Core's Peek, with the Event an attached one follows and Detach above it (#497).
  peekAside: BlockerAttachment,
  href: () => BLOCKERS_HREF,
  order: 32,
  builtIn: true,
};

/** The `blocker_template` Document type (ADR 0029): the shape of a one-off blocker, on no day. */
const blockerTemplateType: DocumentTypeDef = {
  id: BLOCKER_TEMPLATE_TYPE,
  label: "Blocker templates",
  icon: Ban,
  titleRule: "name",
  body: "none",
  fields: [
    { key: "durationMin", label: "Length (min)", kind: "number", column: true },
    { key: "color", label: "Colour", kind: "text" },
  ],
  linkable: { subtitle: (d) => formatDuration(durationOf(d as BlockerTemplate)) },
  href: () => TEMPLATES_HREF,
  order: 33,
  builtIn: true,
};

/**
 * The Calendar App owns Events (CONTEXT.md). The month/week grids are Core
 * Surfaces, and so is where Events live: the App names no Module (ADR 0057).
 */
export const calendarApp: AppManifest = {
  id: APP_ID,
  title: "Calendar",
  icon: CalendarClock,
  color: "var(--chart-violet)",
  types: [eventType, eventTemplateType, timeBlockerType, blockerTemplateType],
  screens: [
    {
      id: "calendar.events",
      title: "Events",
      path: "events",
      // A place of the Calendar's (ADR 0152), not a page of its own under /app/.
      route: EVENTS_PATH,
      icon: CalendarClock,
      component: EventsScreen,
    },
  ],
  cards: [
    {
      id: "calendar.upcoming",
      title: "Upcoming events",
      description: "The next two weeks of events",
      component: UpcomingEventsCard,
      defaultSize: { w: 3, h: 6 },
      minSize: { w: 2, h: 3 },
      tagFilterable: true,
    },
    {
      id: "calendar.next",
      title: "Next events",
      description: "The next few events with a day countdown",
      component: NextEventsCard,
      defaultSize: { w: 3, h: 6 },
      minSize: { w: 2, h: 3 },
      tagFilterable: true,
      settings: nextEventsSettings,
      instanceTitle: nextEventsTitle,
    },
    {
      id: "calendar.countdown",
      title: "Countdown",
      description: "Big number of days until one chosen event",
      component: CountdownCard,
      defaultSize: { w: 2, h: 4 },
      minSize: { w: 2, h: 3 },
      settings: countdownSettings,
      instanceTitle: useCountdownTitle,
    },
  ],
  commands: calendarCommands,
  useCommands: useTemplateCommands,
  timed: calendarTimed,
  daylog: calendarDaylog,
  // Intake (ADR 0050): something handed over from another App — a selected booking — becomes an Event; the day and time are asked here.
  intakes: [{ id: "event", title: "Event", icon: CalendarClock, dialog: EventDialog }],
};

export { EVENTS, EVENT_TYPE, EVENT_TEMPLATE_TYPE, TIME_BLOCKER_TYPE, BLOCKER_TEMPLATE_TYPE };
export type { BlockerTemplate, Event, EventTemplate, TimeBlocker } from "./domain/types";

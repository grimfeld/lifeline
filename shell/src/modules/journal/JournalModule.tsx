import { useEffect, type ReactNode } from "react";
import { Navigate, useLocation } from "react-router";
import { CalendarRange, Images, LayoutGrid, NotebookPen, Settings, Shapes } from "lucide-react";
import { currentWorkspaceId, type OverviewSlot } from "@lifeline/core";
import { handModule, type ModulePlace } from "../handModule";
import { overviewPage } from "../Overview";
import { JournalSettings } from "./JournalSettings";
import { rememberJournalPlace, whereTheJournalOpens } from "./journalOpening";

/**
 * Home (`/module/journal`, where the Hub opens the Journal): today's Day, or
 * where it was left off, or this month's review, as its Settings say on this
 * device. Open today and links to a date have addresses of their own.
 */
function JournalHome() {
  return <Navigate to={whereTheJournalOpens(currentWorkspaceId())} replace />;
}

/**
 * The Journal's places (ADR 0148): Write (today's Day), Reviews (this week,
 * month, quarter and year, then the past ones), Memories, and Types, whose
 * second tab is Templates (`/app/journal/t?tab=templates`, still the Types
 * place), then the Journal's Overview of Cards and its Settings, Module pages
 * of its own. A stretch is chosen inside Reviews, never here.
 */
export const JOURNAL_PLACES: ModulePlace[] = [
  { key: "write", title: "Write", icon: NotebookPen, screen: "notes.journal" },
  { key: "reviews", title: "Reviews", icon: CalendarRange, screen: "notes.reviews", nested: true },
  { key: "memories", title: "Memories", icon: Images, screen: "memories.memories" },
  { key: "types", title: "Types", icon: Shapes, screen: "notes.types" },
  { key: "overview", title: "Overview", icon: LayoutGrid, page: "overview" },
  { key: "settings", title: "Settings", icon: Settings, page: "settings" },
];

/**
 * The Journal's Overview at first (spec #903): the ten Journal Cards that need
 * no setting. Mentions of…, Pinned note, Folder, Tag and Saved search wait in
 * Add a Card, as each needs something chosen first.
 */
export const JOURNAL_OVERVIEW_CARDS: OverviewSlot[] = [
  { cardId: "notes.today" },
  { cardId: "notes.daylog" },
  { cardId: "notes.capture" },
  { cardId: "notes.on-this-day" },
  { cardId: "notes.streak" },
  { cardId: "notes.writing" },
  { cardId: "notes.recent" },
  { cardId: "notes.people" },
  { cardId: "notes.unresolved" },
  { cardId: "notes.random" },
];

/** The Journal's Overview: its Cards, rearranged as on any Module's Overview (ADR 0066); the Journal still opens on Write. */
const JournalOverview = overviewPage({ moduleId: "journal", title: "Overview", defaults: JOURNAL_OVERVIEW_CARDS });

/**
 * The Journal (ADR 0068): living day to day in writing, in an interface of its
 * own — today's Day, the reviews of the stretches it sits in, the user's own
 * Types homed here, and every type's Templates. The Vault is only the raw
 * editor now.
 */
const journalModule = handModule({
  id: "journal",
  title: "Journal",
  places: JOURNAL_PLACES,
  pages: [
    { path: "", component: JournalHome },
    { path: "overview", component: JournalOverview },
    { path: "settings", component: JournalSettings },
  ],
});

/** The Journal's chrome, noting each place it shows as where it was left off (its Settings may open there). */
function JournalLayout({ children, bare }: { children: ReactNode; bare?: boolean }) {
  const { pathname, search } = useLocation();
  useEffect(() => rememberJournalPlace(currentWorkspaceId(), pathname + search), [pathname, search]);
  return <journalModule.Layout bare={bare}>{children}</journalModule.Layout>;
}

export const journalShell = { ...journalModule, Layout: JournalLayout };

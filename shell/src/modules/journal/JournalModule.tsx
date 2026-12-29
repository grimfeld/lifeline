import { Navigate } from "react-router";
import { CalendarRange, Images, LayoutGrid, NotebookPen, Shapes } from "lucide-react";
import type { OverviewSlot } from "@lifeline/core";
import { handModule, type ModulePlace } from "../handModule";
import { overviewPage } from "../Overview";

/** Home: the Journal opens on today. */
function JournalHome() {
  return <Navigate to="/app/journal" replace />;
}

/**
 * The Journal's places (ADR 0146): Write (today's Day), Reviews (this week,
 * month, quarter and year, then the past ones), Memories, and Types, whose
 * second tab is Templates (`/app/journal/t?tab=templates`, still the Types
 * place), then the Journal's Overview of Cards, a Module page of its own. A
 * stretch is chosen inside Reviews, never here.
 */
export const JOURNAL_PLACES: ModulePlace[] = [
  { key: "write", title: "Write", icon: NotebookPen, screen: "notes.journal" },
  { key: "reviews", title: "Reviews", icon: CalendarRange, screen: "notes.reviews", nested: true },
  { key: "memories", title: "Memories", icon: Images, screen: "memories.memories" },
  { key: "types", title: "Types", icon: Shapes, screen: "notes.types" },
  { key: "overview", title: "Overview", icon: LayoutGrid, page: "overview" },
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
export const journalShell = handModule({
  id: "journal",
  title: "Journal",
  places: JOURNAL_PLACES,
  pages: [
    { path: "", component: JournalHome },
    { path: "overview", component: JournalOverview },
  ],
});

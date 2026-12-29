import { Navigate } from "react-router";
import { CalendarRange, Images, LayoutTemplate, NotebookPen, Shapes } from "lucide-react";
import { handModule, type ModulePlace } from "../handModule";

/** Home: the Journal opens on today. */
function JournalHome() {
  return <Navigate to="/app/journal" replace />;
}

/**
 * The Journal's places (ADR 0146): Write (today's Day), Reviews (this week,
 * month, quarter and year, then the past ones), Memories, Types, and
 * Templates until it becomes Types' second tab. A stretch is chosen inside
 * Reviews, never here.
 */
export const JOURNAL_PLACES: ModulePlace[] = [
  { key: "write", title: "Write", icon: NotebookPen, screen: "notes.journal" },
  { key: "reviews", title: "Reviews", icon: CalendarRange, screen: "notes.reviews", nested: true },
  { key: "memories", title: "Memories", icon: Images, screen: "memories.memories" },
  { key: "types", title: "Types", icon: Shapes, screen: "notes.types" },
  { key: "templates", title: "Templates", icon: LayoutTemplate, screen: "notes.templates" },
];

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
  pages: [{ path: "", component: JournalHome }],
});

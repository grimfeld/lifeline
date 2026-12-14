import { Shapes, Sun } from "lucide-react";
import { TodayPage, TopicPage, TopicsPage } from "@lifeline/app-languages";
import { handModule } from "../handModule";

/**
 * Knowledge (ADR 0057, ADR 0073): Today, then the Topics, each a page of its
 * own with its sections — Practice, Kept, Decks, Puzzles and Settings. The pages are the
 * Knowledge App's (their paths in its `places.ts`); the Module only arranges
 * them. Its id stays "languages" — Workspaces and Phone bars store it.
 */
export const knowledgeShell = handModule({
  id: "languages",
  title: "Knowledge",
  places: [
    { key: "today", title: "Today", icon: Sun, page: "" },
    { key: "topics", title: "Topics", icon: Shapes, page: "topics", nested: true },
  ],
  pages: [
    { path: "", component: TodayPage },
    { path: "topics", component: TopicsPage },
    { path: "topics/:id", component: TopicPage },
    { path: "topics/:id/:section", component: TopicPage },
  ],
});

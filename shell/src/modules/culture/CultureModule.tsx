import { Clapperboard, Disc3, Gamepad2, Landmark, Library, Settings, Sparkles } from "lucide-react";
import { overviewPage } from "../Overview";
import { handModule } from "../handModule";
import { CultureSettings } from "./CultureSettings";
import { CultureStage } from "./CultureStage";
import { NOW_CARDS } from "./nowCards";

/**
 * Culture's Overview, "Now": it opens on the stage (ADR 0140), fixed above
 * the Cards — what is on the go right now and today's artwork from the
 * Museum, the whole of the present, which no one shelf could show. The Cards
 * below are what is waiting; they are the default, and each Workspace may
 * rearrange them (ADR 0066).
 */
const CultureNow = overviewPage({
  moduleId: "culture",
  title: "Now",
  above: CultureStage,
  defaults: NOW_CARDS,
});

/**
 * Culture (ADR 0057): Now first, then each shelf, then its Settings (#849:
 * which theme it wears). Library, Cinema, Discotheque, Arcade and Museum keep
 * their screens and their ownership; Culture decides the arrangement.
 */
export const cultureShell = handModule({
  id: "culture",
  title: "Culture",
  places: [
    { key: "now", title: "Now", icon: Sparkles, page: "" },
    { key: "library", title: "Library", icon: Library, screen: "library.main" },
    { key: "cinema", title: "Cinema", icon: Clapperboard, screen: "cinema.main" },
    { key: "discotheque", title: "Discotheque", icon: Disc3, screen: "discotheque.main" },
    { key: "arcade", title: "Arcade", icon: Gamepad2, screen: "arcade.main" },
    { key: "museum", title: "Museum", icon: Landmark, screen: "museum.main" },
    { key: "settings", title: "Settings", icon: Settings, page: "settings" },
  ],
  pages: [
    { path: "", component: CultureNow },
    { path: "settings", component: CultureSettings },
  ],
});

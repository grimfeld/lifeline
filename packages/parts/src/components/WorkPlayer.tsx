import { useNarrow } from "@lifeline/ui";
import { BookPlayer } from "./BookPlayer";
import { DeckPlayer } from "./DeckPlayer";
import { HandheldPlayer } from "./HandheldPlayer";
import { ScreenPlayer } from "./ScreenPlayer";
import {
  MainActButton,
  PlainCover,
  type StageEntry,
  type StagePlayers,
} from "./Stage";

/** Each medium's Player (ADR 0140): books, comics and manga open as a book, series and films show on a screen, albums play on a deck, games on a handheld. */
export const MEDIUM_PLAYERS: StagePlayers = {
  book: BookPlayer,
  comic: BookPlayer,
  manga: BookPlayer,
  series: ScreenPlayer,
  movie: ScreenPlayer,
  music: DeckPlayer,
  game: HandheldPlayer,
};

/**
 * A Work page's player (ADR 0140), in place of its cover while the work is in
 * progress: the medium's Player (its plain cover art for a medium without one),
 * the main button under it. It owns no rule: a Part pressed in it is the Parts
 * kit's mark, as a tap in the Parts section, so each shows the other's change.
 */
export function WorkPlayer({
  work,
  players = MEDIUM_PLAYERS,
}: {
  work: StageEntry;
  players?: StagePlayers;
}) {
  const narrow = useNarrow();
  const Player = players[work.type] ?? PlainCover;
  return (
    <div
      data-work-player=""
      className="grid min-w-0 justify-items-center gap-3 cq-md:justify-items-start"
    >
      <Player work={work} />
      <MainActButton work={work} size={narrow ? "touch" : "default"} />
    </div>
  );
}

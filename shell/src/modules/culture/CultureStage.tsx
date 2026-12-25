import { useArcadeStage } from "@lifeline/app-arcade";
import { useCinemaStage } from "@lifeline/app-cinema";
import { useDiscothequeStage } from "@lifeline/app-discotheque";
import { useLibraryStage } from "@lifeline/app-library";
import { BookPlayer, Stage, type StageEntry, type StagePlayers } from "@lifeline/parts";

/** Each medium's Player (ADR 0140): books, comics and manga open as a book; the rest show their plain cover for now. */
const PLAYERS: StagePlayers = { book: BookPlayer, comic: BookPlayer, manga: BookPlayer };

/**
 * Culture's stage (ADR 0140), above Now's Cards: every work in progress across
 * Library, Cinema, Discotheque and Arcade, each handed in by its own App (no
 * App imports another). Undefined until every shelf has answered, so the stage
 * keeps its height rather than jumping between works.
 */
export function CultureStage() {
  const shelves = [useLibraryStage(), useCinemaStage(), useDiscothequeStage(), useArcadeStage()];
  const works: StageEntry[] | undefined = shelves.every(Boolean) ? shelves.flatMap((s) => s!) : undefined;
  return <Stage works={works} players={PLAYERS} />;
}

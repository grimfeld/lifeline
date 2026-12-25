import { arcadeStageAdd, useArcadeStage, useArcadeWaiting } from "@lifeline/app-arcade";
import { cinemaStageAdd, useCinemaStage, useCinemaWaiting } from "@lifeline/app-cinema";
import { discothequeStageAdd, useDiscothequeStage, useDiscothequeWaiting } from "@lifeline/app-discotheque";
import { libraryStageAdd, useLibraryStage, useLibraryWaiting } from "@lifeline/app-library";
import { useMuseumStage } from "@lifeline/app-museum";
import { useCurrentWorkspaceId } from "@lifeline/core";
import { BookPlayer, DeckPlayer, HandheldPlayer, ScreenPlayer, Stage, type StageEntry, type StagePlayers, type WaitingEntry } from "@lifeline/parts";
import { useStageMemory } from "./stageMemory";

/** Each medium's Player (ADR 0140): books, comics and manga open as a book, series and films show on a screen, albums play on a deck, games on a handheld (today's artwork hangs in its frame on the stage itself). */
const PLAYERS: StagePlayers = { book: BookPlayer, comic: BookPlayer, manga: BookPlayer, series: ScreenPlayer, movie: ScreenPlayer, music: DeckPlayer, game: HandheldPlayer };

const ADDS = [libraryStageAdd, cinemaStageAdd, discothequeStageAdd, arcadeStageAdd];

/**
 * Culture's stage (ADR 0140), above Now's Cards: every work in progress across
 * Library, Cinema, Discotheque and Arcade, each handed in by its own App (no
 * App imports another), then the Museum's artwork of the day. Undefined until
 * every shelf has answered, so the stage keeps its height rather than jumping
 * between works. The work last chosen and the fold are this device's, per
 * Workspace (`stageMemory`).
 */
export function CultureStage() {
  const shelves = [useLibraryStage(), useCinemaStage(), useDiscothequeStage(), useArcadeStage()];
  const waiting = [useLibraryWaiting(), useCinemaWaiting(), useDiscothequeWaiting(), useArcadeWaiting()];
  const artwork = useMuseumStage();
  const memory = useStageMemory(useCurrentWorkspaceId());
  const loaded = shelves.every(Boolean) && waiting.every(Boolean) && artwork !== undefined;
  const works: StageEntry[] | undefined = loaded ? shelves.flatMap((s) => s ?? []) : undefined;
  const waitingWorks: WaitingEntry[] = loaded ? waiting.flatMap((w) => w ?? []) : [];
  return (
    <Stage
      works={works}
      players={PLAYERS}
      artwork={artwork ?? null}
      waiting={waitingWorks}
      adds={ADDS}
      chosenId={memory.chosenId}
      onChoose={memory.choose}
      folded={memory.folded}
      onFold={memory.fold}
    />
  );
}

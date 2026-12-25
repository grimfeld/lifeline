import { useState, type ComponentType, type ReactElement, type ReactNode } from "react";
import { Button, cn, PhoneDock, usePhone } from "@lifeline/ui";
import { MoreHorizontal } from "lucide-react";
import { finishBeside, mainActOf, progressLine, sinceLine, stageCurrent, stageOrder, type StageWork } from "../stage";
import type { Group, Part, Pos } from "../domain";
import type { PartsKit, PartsWork } from "../kit";
import { announceRead, attempt } from "./announce";
import { PartDialog } from "./PartDialog";

/**
 * A work as the stage takes it from its App (ADR 0140): what it shows
 * (`StageWork`) and the App's own acts. The stage owns no rule: the next Part
 * is the Parts kit's, the finish and the menu the App's.
 */
export interface StageEntry extends StageWork {
  /** Read the next Part today, exactly as "+1" does — its toast offers Mark done after the last known one. */
  readNext(): Promise<void>;
  /** The App's finish, as its actions menu runs it (a toast, no sheet). */
  finish(): void;
  /** The App's actions menu for this work, opened by `trigger`. */
  menu(trigger: ReactElement): ReactNode;
  /** What a Player does with one Part, as a tap in the Parts section does; none for a medium without Parts. */
  parts?: StageParts;
}

/** One Part's acts from a Player: the Parts kit's mark and unmark, and the Part dialog. */
export interface StageParts {
  /** Read it today, announced as "+1" announces it (the last known one offers Mark done). */
  mark(pos: Pos): Promise<void>;
  /** Untick a Part read on a day of its own. */
  unmark(pos: Pos): Promise<void>;
  /** Its Part dialog, closed by `onClose`. */
  dialog(pos: Pos, onClose: () => void): ReactNode;
}

/**
 * The Parts half of a work's stage entry, for an App with a Parts kit: its run
 * from the App's one shared query, and the next Part read as "+1" reads it.
 * A medium without Parts (a film) gets no run and nothing to read.
 */
export function partsOnStage<W extends PartsWork>(kit: PartsKit<W>, work: W, all: { parts: Part[]; groups: Group[] }): Pick<StageEntry, "run" | "readNext" | "parts"> {
  const medium = kit.config.mediumOf(work);
  if (!medium) return { run: null, readNext: async () => {} };
  const parts = all.parts.filter((p) => p.work === work.id);
  return {
    run: { medium, work, parts, groups: all.groups.filter((g) => g.work === work.id) },
    readNext: async () => announceRead(kit, work, medium, await kit.readNext(work)),
    parts: {
      mark: async (pos) => announceRead(kit, work, medium, await kit.markRead(work, pos)),
      unmark: (pos) => kit.markUnread(work, pos),
      dialog: (pos, onClose) => <PartDialog kit={kit} work={work} medium={medium} pos={pos} parts={parts} onClose={onClose} />,
    },
  };
}

/** How one medium draws a work in progress (CONTEXT.md, Player). A medium without one shows its plain cover. */
export type StagePlayer = ComponentType<{ work: StageEntry }>;

/** Media → Players, by Document type ("book", "manga"…). The stage falls back to `PlainCover` for the rest. */
export type StagePlayers = Partial<Record<string, StagePlayer>>;

/**
 * A work's cover with its titled tile when there is none or it fails to load
 * (in a Player only: covers elsewhere stay as they are). Drawn for the eye:
 * the title beside it is what a screen reader reads.
 */
export function CoverArt({ work, size = "player" }: { work: Pick<StageWork, "title" | "coverUrl" | "cover">; size?: "player" | "page" | "strip" }) {
  const [failed, setFailed] = useState<string | null>(null);
  const square = work.cover === "square";
  const shape =
    size === "player"
      ? square
        ? "size-44 cq-md:size-56"
        : "h-60 w-40 cq-md:h-72 cq-md:w-48"
      : size === "page"
        ? square
          ? "size-24 cq-md:size-28"
          : "h-32 w-22 cq-md:h-40 cq-md:w-28"
        : square
        ? "size-14"
        : "h-16 w-11";
  if (work.coverUrl && failed !== work.coverUrl) {
    return <img src={work.coverUrl} alt="" aria-hidden="true" onError={() => setFailed(work.coverUrl)} className={cn(shape, "shrink-0 rounded-lg object-cover shadow-lg")} />;
  }
  return (
    <div aria-hidden="true" className={cn(shape, "bg-muted text-muted-foreground flex shrink-0 items-center justify-center overflow-hidden rounded-lg border text-center shadow-lg", size === "strip" ? "p-0.5 text-2xs leading-tight" : size === "page" ? "p-2 text-xs" : "p-3 text-sm")}>
      <span className={cn("min-w-0", size === "strip" ? "line-clamp-3" : "line-clamp-5")}>{work.title}</span>
    </div>
  );
}

/** The Player of a medium that has none yet: its plain cover (ADR 0140: "a new medium needs a player, or falls back to its plain cover"). */
export function PlainCover({ work }: { work: StageEntry }) {
  return <CoverArt work={work} />;
}

/** The stage's height, kept while works load so nothing below jumps. */
const STAGE_HEIGHT = "min-h-96 cq-md:min-h-80";

/**
 * The Stage (CONTEXT.md, ADR 0140): the fixed top of Culture's Now. One work
 * in progress in its medium's Player, its title, maker and progress, the main
 * button naming the next act (in the Phone dock on a phone), Finish and ⋯
 * beside it, and the strip of everything in progress to switch between.
 * `works` is undefined while they load. The choice is the stage's own unless
 * `chosenId` and `onChoose` hand it in.
 */
export function Stage({
  works,
  players = {},
  chosenId,
  onChoose,
}: {
  works: StageEntry[] | undefined;
  players?: StagePlayers;
  chosenId?: string | null;
  onChoose?: (id: string) => void;
}) {
  const [ownChoice, setOwnChoice] = useState<string | null>(null);
  const phone = usePhone();
  const chosen = onChoose ? chosenId : ownChoice;
  const choose = onChoose ?? setOwnChoice;

  if (!works) return <div aria-busy="true" aria-label="In progress" role="region" className={cn("bg-card rounded-lg border", STAGE_HEIGHT)} />;
  const ordered = stageOrder(works);
  const current = stageCurrent(ordered, chosen);
  if (!current) return null;

  const Player = players[current.type] ?? PlainCover;
  const main = mainActOf(current);
  const progress = progressLine(current);
  const meta = [current.maker, current.year ? String(current.year) : ""].filter(Boolean).join(" · ");
  const size = phone ? "touch" : "lg";

  return (
    <section aria-label="In progress" className={cn("relative isolate flex flex-col overflow-hidden rounded-lg border", STAGE_HEIGHT)}>
      {/* The cover itself, blurred under a dark layer strong enough to keep every text at 4.5:1 whatever the cover (no colour is read from it). */}
      {current.coverUrl && <img src={current.coverUrl} alt="" aria-hidden="true" className="absolute inset-0 -z-20 size-full scale-110 object-cover blur-2xl" />}
      <div aria-hidden="true" className="bg-background/90 absolute inset-0 -z-10" />

      <div className="grid flex-1 items-center gap-4 p-4 cq-md:grid-cols-[auto_minmax(0,1fr)] cq-md:gap-6 cq-md:p-6">
        <div className="flex justify-center">
          <Player work={current} />
        </div>
        <div className="grid min-w-0 content-center gap-1">
          <p className="text-muted-foreground text-sm">{sinceLine(current)}</p>
          <h2 className="text-2xl font-semibold tracking-tight">{current.title}</h2>
          {meta && <p className="text-muted-foreground truncate text-sm">{meta}</p>}
          {progress && <p className="text-sm font-medium tabular-nums">{progress}</p>}
          <div className="flex flex-wrap items-center gap-2 pt-3">
            <PhoneDock>
              <Button size={size} className="min-w-0" onClick={() => void attempt(async () => (main.kind === "next" ? current.readNext() : current.finish()))}>
                <span className="truncate">{main.label}</span>
              </Button>
            </PhoneDock>
            {finishBeside(current) && (
              <Button size={size} variant="outline" onClick={() => current.finish()}>
                {current.finishVerb}
              </Button>
            )}
            {current.menu(
              <Button size={phone ? "touch" : "icon-lg"} variant="outline" aria-label="More actions">
                <MoreHorizontal />
              </Button>,
            )}
          </div>
        </div>
      </div>

      <StageStrip works={ordered} current={current} onChoose={choose} />
    </section>
  );
}

/**
 * The strip: every work in progress, latest started first. The one on the
 * stage is pressed — a ring and a bar under it, not colour alone — and each is
 * named for a screen reader ("Vinland Saga, reading").
 */
export function StageStrip({ works, current, onChoose }: { works: StageWork[]; current: StageWork | null; onChoose: (id: string) => void }) {
  return (
    <div role="group" aria-label="Works in progress" data-scroll-x="" className="flex gap-2 overflow-x-auto border-t px-4 py-3 cq-md:px-6">
      {works.map((w) => {
        const on = w.id === current?.id;
        return (
          <button
            key={w.id}
            type="button"
            aria-pressed={on}
            aria-label={`${w.title}, ${w.doing.toLowerCase()}`}
            onClick={() => onChoose(w.id)}
            className={cn(
              "focus-visible:ring-ring hover:bg-accent flex shrink-0 flex-col items-center gap-1 rounded-md p-1 focus-visible:ring-2 focus-visible:outline-none",
              on && "ring-foreground bg-accent ring-2",
            )}
          >
            <CoverArt work={w} size="strip" />
            <span aria-hidden="true" className={cn("h-0.5 w-6 rounded-full", on ? "bg-foreground" : "bg-transparent")} />
          </button>
        );
      })}
    </div>
  );
}

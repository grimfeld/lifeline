import {
  useState,
  type ComponentType,
  type ReactElement,
  type ReactNode,
} from "react";
import {
  Button,
  cn,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  PhoneDock,
  useNarrow,
} from "@lifeline/ui";
import { ChevronDown, ChevronUp, MoreHorizontal, Plus } from "lucide-react";
import {
  finishBeside,
  mainActOf,
  progressLine,
  sinceLine,
  stageOrder,
  stageShows,
  waitingOnStage,
  type StageArtwork,
  type StageWork,
  type WaitingWork,
} from "../stage";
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
export function partsOnStage<W extends PartsWork>(
  kit: PartsKit<W>,
  work: W,
  all: { parts: Part[]; groups: Group[] },
): Pick<StageEntry, "run" | "readNext" | "parts"> {
  const medium = kit.config.mediumOf(work);
  if (!medium) return { run: null, readNext: async () => {} };
  const parts = all.parts.filter((p) => p.work === work.id);
  return {
    run: {
      medium,
      work,
      parts,
      groups: all.groups.filter((g) => g.work === work.id),
    },
    readNext: async () =>
      announceRead(kit, work, medium, await kit.readNext(work)),
    parts: {
      mark: async (pos) =>
        announceRead(kit, work, medium, await kit.markRead(work, pos)),
      unmark: (pos) => kit.markUnread(work, pos),
      dialog: (pos, onClose) => (
        <PartDialog
          kit={kit}
          work={work}
          medium={medium}
          pos={pos}
          parts={parts}
          onClose={onClose}
        />
      ),
    },
  };
}

/** How one medium draws a work in progress (CONTEXT.md, Player). A medium without one shows its plain cover. */
export type StagePlayer = ComponentType<{ work: StageEntry }>;

/** Media → Players, by Document type ("book", "manga"…). The stage falls back to `PlainCover` for the rest. */
export type StagePlayers = Partial<Record<string, StagePlayer>>;

/** The first letter or digit of the title's first two words ("Kind of Blue" → "KB": short words are skipped when others remain). */
function initialsOf(title: string): string {
  const words = title.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w));
  const long = words.filter((w) => w.length > 2);
  return (long.length ? long : words)
    .slice(0, 2)
    .map((w) => w.match(/[\p{L}\p{N}]/u)![0].toUpperCase())
    .join("");
}

/**
 * A work's cover with its titled tile when there is none or it fails to load
 * (in a Player only: covers elsewhere stay as they are). A record's round
 * label is too small for a title, so it takes the title's initials. Drawn for
 * the eye: the title beside it is what a screen reader reads.
 */
export function CoverArt({
  work,
  size = "player",
}: {
  work: Pick<StageWork, "title" | "coverUrl" | "cover">;
  size?: "player" | "page" | "screen" | "strip" | "label";
}) {
  const [failed, setFailed] = useState<string | null>(null);
  const square = work.cover === "square";
  const shape =
    size === "label"
      ? // A record's round label: the whole of the box it sits in.
        "size-full"
      : size === "screen"
        ? // The height of the screen it shows on, in its own shape.
          square
          ? "aspect-square h-full"
          : "aspect-2/3 h-full"
        : size === "player"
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
    return (
      <img
        src={work.coverUrl}
        alt=""
        aria-hidden="true"
        onError={() => setFailed(work.coverUrl)}
        className={cn(
          shape,
          "shrink-0 rounded-lg object-cover shadow-lg",
          size === "label" && "rounded-full",
        )}
      />
    );
  }
  return (
    <div
      aria-hidden="true"
      className={cn(
        shape,
        "bg-muted text-muted-foreground flex shrink-0 items-center justify-center overflow-hidden rounded-lg border text-center shadow-lg",
        size === "strip" || size === "label"
          ? "p-0.5 text-2xs leading-tight"
          : size === "page" || size === "screen"
            ? "p-2 text-xs"
            : "p-3 text-sm",
        size === "label" && "rounded-full",
      )}
    >
      <span
        className={cn(
          "min-w-0",
          size === "strip" ? "line-clamp-3" : "line-clamp-5",
        )}
      >
        {size === "label" ? initialsOf(work.title) : work.title}
      </span>
    </div>
  );
}

/** The Player of a medium that has none yet: its plain cover (ADR 0140: "a new medium needs a player, or falls back to its plain cover"). */
export function PlainCover({ work }: { work: StageEntry }) {
  return <CoverArt work={work} />;
}

/**
 * The main button (in the Phone dock on a phone): the next Part in the medium's
 * act, exactly as "+1" reads it, or the finish verb when there is none to read.
 */
export function MainActButton({
  work,
  size,
}: {
  work: StageEntry;
  size: "touch" | "default" | "lg";
}) {
  const main = mainActOf(work);
  return (
    <PhoneDock>
      <Button
        size={size}
        className="min-w-0"
        onClick={() =>
          void attempt(async () =>
            main.kind === "next" ? work.readNext() : work.finish(),
          )
        }
      >
        <span className="truncate">{main.label}</span>
      </Button>
    </PhoneDock>
  );
}

/** Today's artwork as the Museum hands it in: the On display pick, and the opening of its Exhibition. */
export interface StageArtworkEntry extends StageArtwork {
  /** Open the Exhibition it hangs in. */
  open(): void;
}

/** A work waiting, as its App hands it to the empty stage, with the App's own start. */
export interface WaitingEntry extends WaitingWork {
  /** The App's start, as its waiting Card starts it. */
  start(): void;
}

/** An App's add, offered by the empty stage when nothing is waiting: its own add dialog. */
export interface StageAdd {
  /** "Add to Library". */
  label: string;
  dialog: ComponentType<{
    open: boolean;
    onOpenChange: (open: boolean) => void;
  }>;
}

/**
 * The stage's least height, open and folded: the loading placeholder takes the
 * one the stage will resolve to, so the Cards below don't jump. Every Player
 * draws in one fixed box (below), so the medium doesn't change it. Measured in
 * a browser on a stage with a one-line title and four short lines (today's
 * artwork, the tallest: on display, title, maker, place) and the strip: open
 * 677px on a phone (the open book 653px, a plain cover 653px), 441px at the
 * desk for every medium; folded 281px and 273px (a book or a cover 257px and
 * 249px). The empty stage takes the one it would load in, open or folded.
 */
const OPEN_HEIGHT = "min-h-170 cq-md:min-h-112";
const FOLDED_HEIGHT = "min-h-71 cq-md:min-h-69";

/** The strip's word for today's artwork, after its title. */
const ON_DISPLAY = "On display today";

/**
 * The Stage (CONTEXT.md, ADR 0140): the fixed top of Culture's Now. One work
 * in progress in its medium's Player, its title, maker and progress, the main
 * button naming the next act (in the Phone dock on a phone), Finish and ⋯
 * beside it, and the strip of everything in progress, then today's artwork,
 * to switch between. Folded, the Player gives way to a small cover; the rest
 * stays. With nothing in progress and nothing hanging it offers what waits.
 * `works` is undefined while they load. The choice and the fold are the
 * stage's own unless `chosenId`/`onChoose` and `folded`/`onFold` hand them in.
 */
export function Stage({
  works,
  players = {},
  chosenId,
  onChoose,
  folded,
  onFold,
  artwork = null,
  waiting = [],
  adds = [],
}: {
  works: StageEntry[] | undefined;
  players?: StagePlayers;
  chosenId?: string | null;
  onChoose?: (id: string) => void;
  folded?: boolean;
  onFold?: (folded: boolean) => void;
  /** Today's artwork, the one the On display Card shows; null with nothing hanging. */
  artwork?: StageArtworkEntry | null;
  /** Every work waiting across the Apps, for the empty stage to offer. */
  waiting?: WaitingEntry[];
  /** The Apps' adds, for the empty stage when nothing waits. */
  adds?: StageAdd[];
}) {
  const [ownChoice, setOwnChoice] = useState<string | null>(null);
  const [ownFold, setOwnFold] = useState(false);
  const narrow = useNarrow();
  const chosen = onChoose ? chosenId : ownChoice;
  const choose = onChoose ?? setOwnChoice;
  const isFolded = onFold ? !!folded : ownFold;
  const fold = onFold ?? setOwnFold;

  if (!works)
    return (
      <div
        aria-busy="true"
        aria-label="In progress"
        role="region"
        className={cn(
          "bg-card rounded-lg border",
          isFolded ? FOLDED_HEIGHT : OPEN_HEIGHT,
        )}
      />
    );
  const ordered = stageOrder(works);
  const shows = stageShows(ordered, artwork, chosen);
  if (shows.kind === "empty")
    return (
      <EmptyStage
        waiting={waitingOnStage(waiting)}
        adds={adds}
        folded={isFolded}
      />
    );

  const size = narrow ? "touch" : "lg";
  const backdrop =
    shows.kind === "work" ? shows.work.coverUrl : shows.artwork.imageUrl;
  const foldButton = (
    <Button
      size={narrow ? "touch" : "icon-lg"}
      variant="outline"
      aria-label={isFolded ? "Open the player" : "Fold the player away"}
      aria-expanded={!isFolded}
      onClick={() => fold(!isFolded)}
    >
      {isFolded ? <ChevronDown /> : <ChevronUp />}
    </Button>
  );

  let picture: ReactNode;
  let lines: ReactNode;
  let buttons: ReactNode;
  if (shows.kind === "work") {
    const current = shows.work;
    const Player = players[current.type] ?? PlainCover;
    const progress = progressLine(current);
    const meta = [current.maker, current.year ? String(current.year) : ""]
      .filter(Boolean)
      .join(" · ");
    picture = isFolded ? (
      <CoverArt work={current} size="strip" />
    ) : (
      <Player work={current} />
    );
    lines = (
      <>
        <p className="text-muted-foreground text-sm">{sinceLine(current)}</p>
        <h2
          className={cn(
            "font-semibold tracking-tight",
            isFolded ? "text-lg" : "text-2xl",
          )}
        >
          {current.title}
        </h2>
        {meta && (
          <p className="text-muted-foreground truncate text-sm">{meta}</p>
        )}
        {progress && (
          <p className="text-sm font-medium tabular-nums">{progress}</p>
        )}
      </>
    );
    buttons = (
      <>
        <MainActButton work={current} size={size} />
        {finishBeside(current) && (
          <Button
            size={size}
            variant="outline"
            onClick={() => current.finish()}
          >
            {current.finishVerb}
          </Button>
        )}
        {current.menu(
          <Button
            size={narrow ? "touch" : "icon-lg"}
            variant="outline"
            aria-label="More actions"
          >
            <MoreHorizontal />
          </Button>,
        )}
      </>
    );
  } else {
    const art = shows.artwork;
    const meta = [art.maker, art.year].filter(Boolean).join(" · ");
    picture = isFolded ? (
      <CoverArt
        work={{ title: art.title, coverUrl: art.imageUrl, cover: "square" }}
        size="strip"
      />
    ) : (
      <FramedArtwork artwork={art} />
    );
    lines = (
      <>
        <p className="text-muted-foreground text-sm">{ON_DISPLAY}</p>
        <h2
          className={cn(
            "font-semibold tracking-tight",
            isFolded ? "text-lg" : "text-2xl",
          )}
        >
          {art.title}
        </h2>
        {meta && (
          <p className="text-muted-foreground truncate text-sm">{meta}</p>
        )}
        {art.place && (
          <p className="text-muted-foreground text-sm">{art.place}</p>
        )}
      </>
    );
    buttons = (
      <PhoneDock>
        <Button size={size} className="min-w-0" onClick={() => art.open()}>
          <span className="truncate">Walk the exhibition</span>
        </Button>
      </PhoneDock>
    );
  }

  return (
    <section
      aria-label="In progress"
      className={cn(
        "relative isolate flex flex-col overflow-hidden rounded-lg border",
        isFolded ? FOLDED_HEIGHT : OPEN_HEIGHT,
      )}
    >
      {/* The cover itself, blurred under a dark layer strong enough to keep every text at 4.5:1 whatever the cover (no colour is read from it). */}
      {backdrop && (
        <img
          src={backdrop}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 -z-20 size-full scale-110 object-cover blur-2xl"
        />
      )}
      <div
        aria-hidden="true"
        className="bg-background/90 absolute inset-0 -z-10"
      />

      <div
        className={cn(
          isFolded
            ? "flex flex-1 items-center gap-3 p-3 cq-md:gap-4 cq-md:px-6"
            : "grid flex-1 items-center gap-4 p-4 cq-md:grid-cols-[auto_minmax(0,1fr)] cq-md:gap-6 cq-md:p-6",
        )}
      >
        {isFolded ? (
          <div className="shrink-0">{picture}</div>
        ) : (
          // One fixed box for every Player, so the stage keeps its height whatever the
          // medium: the open book with six Parts at 44px measures 358px on a phone, the
          // plain cover (and the book's left page) 288px at the desk.
          <div
            data-stage="player"
            className="flex h-90 min-w-0 items-center justify-center cq-md:h-72"
          >
            {picture}
          </div>
        )}
        <div className="grid min-w-0 flex-1 content-center gap-1">
          {lines}
          <div
            className={cn(
              "flex flex-wrap items-center gap-2",
              isFolded ? "pt-1" : "pt-3",
            )}
          >
            {buttons}
            {foldButton}
          </div>
        </div>
      </div>

      <StageStrip
        works={ordered}
        artwork={artwork}
        currentId={shows.kind === "work" ? shows.work.id : shows.artwork.id}
        onChoose={choose}
      />
    </section>
  );
}

/**
 * Today's artwork's Player (CONTEXT.md, ADR 0140): the work framed on a wall,
 * whole, never cropped, the frame and mat round it; the titled tile in the
 * frame when it has no image or it fails to load. The wall keeps a fixed
 * height, so the stage keeps its room while the image loads. Drawn for the
 * eye: the title beside it is what a screen reader reads.
 */
function FramedArtwork({ artwork }: { artwork: StageArtwork }) {
  const [failed, setFailed] = useState<string | null>(null);
  const image = !!artwork.imageUrl && failed !== artwork.imageUrl;
  return (
    <div
      data-player="frame"
      aria-hidden="true"
      className="bg-wall flex h-72 w-80 max-w-full items-center justify-center rounded-lg p-4 shadow-inner cq-md:w-96"
    >
      <div className="bg-frame-mat border-frame flex max-h-full max-w-full min-w-0 items-center justify-center border-8 p-2 shadow-lg">
        {image ? (
          <img
            src={artwork.imageUrl}
            alt=""
            onError={() => setFailed(artwork.imageUrl)}
            className="max-h-56 max-w-full min-w-0 object-contain"
          />
        ) : (
          <CoverArt
            work={{ title: artwork.title, coverUrl: "", cover: "square" }}
          />
        )}
      </div>
    </div>
  );
}

/**
 * The strip: every work in progress, latest started first, then today's
 * artwork. The one on the stage is pressed — a ring and a bar under it, not
 * colour alone — and each is named for a screen reader ("Vinland Saga,
 * reading", "The Kiss, on display today").
 */
export function StageStrip({
  works,
  artwork = null,
  currentId,
  onChoose,
}: {
  works: StageWork[];
  artwork?: StageArtwork | null;
  currentId: string | null;
  onChoose: (id: string) => void;
}) {
  const items = [
    ...works.map((w) => ({
      id: w.id,
      label: `${w.title}, ${w.doing.toLowerCase()}`,
      art: w as Pick<StageWork, "title" | "coverUrl" | "cover">,
    })),
    ...(artwork
      ? [
          {
            id: artwork.id,
            label: `${artwork.title}, ${ON_DISPLAY.toLowerCase()}`,
            art: {
              title: artwork.title,
              coverUrl: artwork.imageUrl,
              cover: "square" as const,
            },
          },
        ]
      : []),
  ];
  return (
    <div
      role="group"
      aria-label="Works in progress"
      data-scroll-x=""
      className="flex gap-2 overflow-x-auto border-t px-4 py-3 cq-md:px-6"
    >
      {items.map((it) => {
        const on = it.id === currentId;
        return (
          <button
            key={it.id}
            type="button"
            aria-pressed={on}
            aria-label={it.label}
            onClick={() => onChoose(it.id)}
            className={cn(
              "focus-visible:ring-ring focus-visible:ring-offset-background hover:bg-accent flex shrink-0 flex-col items-center gap-1 rounded-md p-1 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none",
              on && "ring-foreground bg-accent ring-2",
            )}
          >
            <CoverArt work={it.art} size="strip" />
            <span
              aria-hidden="true"
              className={cn(
                "h-0.5 w-6 rounded-full",
                on ? "bg-foreground" : "bg-transparent",
              )}
            />
          </button>
        );
      })}
    </div>
  );
}

/**
 * The empty stage: nothing in progress and nothing hanging. It says so and
 * offers up to three works waiting, each with its start verb, or the Apps'
 * adds when nothing waits. It keeps the fold's height, as its placeholder
 * did: folded, the works waiting sit in one row (scrolling on a phone).
 */
function EmptyStage({
  waiting,
  adds,
  folded,
}: {
  waiting: WaitingEntry[];
  adds: StageAdd[];
  folded: boolean;
}) {
  const narrow = useNarrow();
  return (
    <section
      aria-label="In progress"
      className={cn(
        "bg-card grid content-center gap-4 rounded-lg border p-4 cq-md:p-6",
        folded ? FOLDED_HEIGHT : OPEN_HEIGHT,
      )}
    >
      <div className="grid gap-1">
        <h2 className="text-xl font-semibold tracking-tight">
          Nothing in progress
        </h2>
        <p className="text-muted-foreground text-sm">
          {waiting.length
            ? "Start one of these, or pick something from a shelf."
            : "Nothing is waiting either. Add something someone told you about."}
        </p>
      </div>
      {waiting.length ? (
        <ul
          data-scroll-x={folded ? "" : undefined}
          className={cn(
            "gap-3",
            folded
              ? "flex overflow-x-auto py-1 pe-1 cq-md:grid cq-md:grid-cols-3 cq-md:overflow-visible"
              : "grid cq-md:grid-cols-3",
          )}
        >
          {waiting.map((w) => (
            <li
              key={w.id}
              className={cn(
                "flex min-w-0 items-center gap-3",
                folded && "w-64 shrink-0 cq-md:w-auto",
              )}
            >
              <CoverArt work={w} size="strip" />
              <div className="min-w-0 flex-1">
                <p className="line-clamp-2 text-sm font-medium">{w.title}</p>
                {w.maker && (
                  <p className="text-muted-foreground truncate text-xs">
                    {w.maker}
                  </p>
                )}
              </div>
              <Button
                size={narrow ? "touch" : "sm"}
                variant="outline"
                className="shrink-0"
                aria-label={`${w.startVerb} ${w.title}`}
                onClick={() => w.start()}
              >
                {w.startVerb}
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <AddMenu adds={adds} />
      )}
    </section>
  );
}

/** **Add**: a menu of the Apps' adds, each opening that App's own add dialog. */
function AddMenu({ adds }: { adds: StageAdd[] }) {
  const [open, setOpen] = useState<number | null>(null);
  const narrow = useNarrow();
  return (
    <div>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button size={narrow ? "touch" : "default"}>
            <Plus /> Add
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          {adds.map((a, i) => (
            <DropdownMenuItem key={a.label} onClick={() => setOpen(i)}>
              {a.label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      {adds.map(({ label, dialog: Dialog }, i) => (
        <Dialog
          key={label}
          open={open === i}
          onOpenChange={(o) => setOpen(o ? i : null)}
        />
      ))}
    </div>
  );
}

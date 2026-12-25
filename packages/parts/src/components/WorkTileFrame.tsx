import { cn, Tip, useNarrow } from "@lifeline/ui";
import { Ban, Check, Play, Star } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import type { TileStatus } from "../tile";

/**
 * A Gallery tile's frame (#799), shared by the shelved media: the object (the drawn
 * book, the box, the sleeve…), then the title (two lines at most, the whole of it in
 * the tooltip), its creator and year, one status line (`tileStatus`) and, where the
 * App keeps them, the stars; under it the actions, always in view.
 *
 * Pressing anywhere on the work opens it, through one button named "Open <title>"
 * (a stretched button: the text and the gaps open it too; the actions sit above it).
 * The App hands in what is its own: the object, its toggles (`TileAction`) and its ⋯
 * menu. In a narrow container the ⋯ moves up beside the title, so the actions left
 * fit a phone's two columns at 44 px each.
 */
export function WorkTileFrame({
  title,
  object,
  byline,
  year,
  status,
  rating = 0,
  actions,
  more,
  onOpen,
}: {
  title: string;
  /** The drawn work: shown at the top of the Open button. An App's drawing hides itself from screen readers. */
  object: ReactNode;
  byline?: ReactNode;
  /** 0 = none. */
  year?: number;
  status: TileStatus;
  /** Whole stars, shown read-only; 0 = none drawn. */
  rating?: number;
  /** The always-visible toggles, each a `TileAction`. */
  actions: ReactNode;
  /** The ⋯ menu, its trigger a `TileAction`-sized button named "More". */
  more?: ReactNode;
  onOpen: () => void;
}) {
  const narrow = useNarrow();
  const dropped = status.kind === "ABANDONED";
  const meta = [byline, year ? year : null].filter(Boolean);
  return (
    <article className="relative grid min-w-0 grid-cols-[minmax(0,1fr)_auto] content-start" data-work-tile>
      <button
        type="button"
        aria-label={`Open ${title}`}
        title={title}
        onClick={onOpen}
        className="focus-visible:ring-ring col-span-2 block w-full rounded-md text-left after:absolute after:inset-0 focus-visible:ring-2 focus-visible:outline-none"
      >
        <span className={cn("block", dropped && "opacity-50")}>{object}</span>
      </button>
      <div className={cn("grid min-w-0 content-start gap-0.5 pt-2", !narrow && "col-span-2")}>
        <p className={cn("line-clamp-2 text-sm font-medium", dropped && "text-muted-foreground line-through")}>{title}</p>
        {meta.length > 0 && (
          <p className="text-muted-foreground truncate text-xs">
            {meta.map((m, i) => (
              <span key={i}>
                {i > 0 && " · "}
                {m}
              </span>
            ))}
          </p>
        )}
        {status.text && <StatusLine status={status} />}
        {rating > 0 && (
          <span role="img" aria-label={`${rating} star${rating > 1 ? "s" : ""}`} className="text-slot-yellow flex items-center gap-0.5">
            {Array.from({ length: rating }, (_, i) => (
              <Star key={i} className="size-3 fill-current" aria-hidden />
            ))}
          </span>
        )}
      </div>
      {narrow && more && <div className="relative col-start-2 row-start-2 pt-1">{more}</div>}
      <div className="relative col-span-2 flex min-w-0 items-center">
        {actions}
        {!narrow && more && <span className="ml-auto">{more}</span>}
      </div>
    </article>
  );
}

const STATUS_ICON = { IN_PROGRESS: Play, DONE: Check, ABANDONED: Ban } as const;

/** In progress, done and dropped each carry an icon as well as their words and tone: never colour alone. */
function StatusLine({ status }: { status: TileStatus }) {
  const Icon = status.kind === "UNSTARTED" ? null : STATUS_ICON[status.kind];
  return (
    <p className={cn("flex min-w-0 items-center gap-1 text-xs", status.kind === "IN_PROGRESS" ? "text-foreground" : status.kind === "DONE" ? "text-success" : "text-muted-foreground")} data-tile-status={status.kind}>
      {Icon && <Icon className="size-3 shrink-0" aria-hidden />}
      <span className="min-w-0 truncate">{status.text}</span>
    </p>
  );
}

/**
 * One of a tile's always-visible toggles: 44 px each way (a phone's thumb, and the
 * desk alike), its name in the tooltip, `aria-pressed` for its state. It stops the
 * press from reaching the Open button beneath.
 */
export function TileAction({ label, pressed, disabled, onPress, className, children }: { label: string; pressed?: boolean; disabled?: boolean; onPress: () => void; className?: string; children: ReactNode }) {
  return (
    <Tip label={label}>
      <button
        type="button"
        aria-pressed={pressed}
        disabled={disabled}
        className={cn("text-muted-foreground hover:text-foreground focus-visible:ring-ring flex size-11 shrink-0 items-center justify-center rounded-md transition-colors focus-visible:ring-2 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-30", className)}
        onClick={(e) => {
          e.stopPropagation();
          onPress();
        }}
      >
        {children}
      </button>
    </Tip>
  );
}

/** The ⋯ trigger, a tile action's size, for an App's menu (`trigger` of its DropdownMenu). Named "More". */
export function TileMoreButton(props: ComponentProps<"button">) {
  return (
    <button
      type="button"
      aria-label="More"
      {...props}
      className={cn("text-muted-foreground hover:text-foreground focus-visible:ring-ring flex size-11 shrink-0 items-center justify-center rounded-md focus-visible:ring-2 focus-visible:outline-none", props.className)}
    />
  );
}

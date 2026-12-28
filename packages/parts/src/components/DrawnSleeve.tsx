import { useState, type ReactNode } from "react";
import { cn } from "@lifeline/ui";

/**
 * A work of the Discotheque's Gallery drawn as a sleeve with its record showing
 * (#809): its real cover on a square sleeve, the black record peeking out on the
 * right; `out` (a work in progress) slides it further out. With no cover, or one
 * that fails to load, the same sleeve in a dashed outline with its title on it,
 * or with none when `untitled` (a drawing too small to hold it, named beside it).
 *
 * Every sleeve stands at the foot of a box of one shape (wider than tall: a
 * Gallery holds only sleeves), so the works of a row
 * stand on one line and nothing jumps as covers arrive. Drawn for the eye only
 * (`aria-hidden`): the tile's Open button names the work. Nothing slides or
 * turns: the record's place is drawn, not animated. No rule lives here.
 */
export function DrawnSleeve({ title, coverUrl, untitled = false, out = false, children }: { title: string; coverUrl: string; untitled?: boolean; out?: boolean; children?: ReactNode }) {
  const [failed, setFailed] = useState<string | null>(null);
  const shown = !!coverUrl && failed !== coverUrl;
  return (
    <span aria-hidden="true" data-drawn-sleeve data-cover={shown ? "shown" : "outline"} data-record={out ? "out" : "in"} className="flex aspect-5/4 w-full items-end justify-center">
      {/* The sleeve and the record beside it: 1 wide for the sleeve, and the share of the record that shows. */}
      <span className={cn("relative h-[85%] max-w-full", out ? "aspect-[1.42/1]" : "aspect-[1.14/1]")}>
        <span
          data-record
          className={cn("absolute top-[2%] right-0 aspect-square h-[96%] rounded-full", shown ? "record-grooves" : "border-muted-foreground border border-dashed")}
        />
        {shown ? (
          <span className="cover-edge relative block aspect-square h-full overflow-hidden rounded-xs shadow-sm">
            <img src={coverUrl} alt="" loading="lazy" onError={() => setFailed(coverUrl)} className="size-full object-cover" />
          </span>
        ) : (
          <span className="border-muted-foreground text-muted-foreground bg-background relative flex aspect-square h-full min-w-0 items-center justify-center overflow-hidden rounded-xs border border-dashed p-2 text-center text-xs">
            {!untitled && <span className="line-clamp-4 min-w-0 wrap-anywhere">{title}</span>}
          </span>
        )}
        {children}
      </span>
    </span>
  );
}

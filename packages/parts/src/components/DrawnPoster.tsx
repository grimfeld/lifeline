import { useState, type ReactNode } from "react";
import type { StripSegment } from "../tile";

/**
 * A work of the Cinema's Gallery drawn as a lit poster (#809): its real cover in a
 * dark frame with a thin rim, light spilling round it. With no cover, or one that
 * fails to load, the same poster in a dashed outline with its title on it, or
 * with none when `untitled` (a drawing too small to hold it, named beside it).
 *
 * `strip`, for a work in progress, runs along the poster's foot: one stretch per
 * Season (or the whole run), as long as it is and filled as far as watched
 * (`runStrip`). Every poster stands at the foot of a box of one shape, so the
 * works of a row stand on one line and nothing jumps as covers arrive. Drawn for
 * the eye only (`aria-hidden`): the tile's Open button names the work. No motion.
 * The App hands in the work; no Shelf or Parts rule lives here.
 */
export function DrawnPoster({ title, coverUrl, untitled = false, strip = [], children }: { title: string; coverUrl: string; untitled?: boolean; strip?: StripSegment[]; children?: ReactNode }) {
  const [failed, setFailed] = useState<string | null>(null);
  const shown = !!coverUrl && failed !== coverUrl;
  return (
    <span aria-hidden="true" data-drawn-poster data-cover={shown ? "shown" : "outline"} className="flex aspect-4/5 w-full items-end justify-center">
      <span className="relative flex aspect-2/3 h-full max-w-full">
        {shown ? (
          <span className="border-poster-frame poster-lit relative size-full overflow-hidden rounded-xs border-4">
            <img src={coverUrl} alt="" loading="lazy" onError={() => setFailed(coverUrl)} className="size-full object-cover" />
          </span>
        ) : (
          <span className="border-muted-foreground text-muted-foreground bg-background flex size-full min-w-0 items-center justify-center overflow-hidden rounded-xs border border-dashed p-2 text-center text-xs">
            {!untitled && <span className="line-clamp-6 min-w-0 wrap-anywhere">{title}</span>}
          </span>
        )}
        {strip.length > 0 && (
          <span data-strip className="bg-poster-frame absolute inset-x-1 bottom-1 flex h-2 gap-0.5 p-0.5">
            {strip.map((s, i) => (
              <span key={i} className="bg-poster-strip min-w-px" style={{ flexGrow: s.size, flexBasis: 0 }}>
                <i className="bg-poster-strip-fill block h-full" style={{ width: `${Math.round((s.read / s.size) * 100)}%` }} />
              </span>
            ))}
          </span>
        )}
        {children}
      </span>
    </span>
  );
}

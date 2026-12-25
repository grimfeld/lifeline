import { useState } from "react";

/**
 * A work of the Arcade's Gallery drawn as a game case (#813): a slate plastic
 * case with a lighter rim and a darker band across its top, the real cover set
 * into it. With no cover, or one that fails to load, the same case in a dashed
 * outline with its title on it.
 *
 * Every case stands at the foot of a box of one shape, so the works of a row
 * stand on one line and nothing jumps as covers arrive. Drawn for the eye only
 * (`aria-hidden`): the tile's Open button names the work. No motion, no rule.
 */
export function DrawnCase({ title, coverUrl }: { title: string; coverUrl: string }) {
  const [failed, setFailed] = useState<string | null>(null);
  const shown = !!coverUrl && failed !== coverUrl;
  return (
    <span aria-hidden="true" data-drawn-case data-cover={shown ? "shown" : "outline"} className="flex aspect-4/5 w-full items-end justify-center">
      <span className="flex aspect-18/25 h-full max-w-full">
        {shown ? (
          <span className="bg-case case-rim flex size-full flex-col overflow-hidden rounded-md">
            <span className="bg-case-band h-[5%] shrink-0" />
            <span className="relative min-h-0 flex-1">
              <img src={coverUrl} alt="" loading="lazy" onError={() => setFailed(coverUrl)} className="absolute inset-1 h-[calc(100%-0.5rem)] w-[calc(100%-0.5rem)] rounded-xs object-cover" />
            </span>
          </span>
        ) : (
          <span className="border-muted-foreground text-muted-foreground flex size-full min-w-0 items-center justify-center overflow-hidden rounded-md border border-dashed p-2 text-center text-xs">
            <span className="line-clamp-6 min-w-0 wrap-anywhere">{title}</span>
          </span>
        )}
      </span>
    </span>
  );
}

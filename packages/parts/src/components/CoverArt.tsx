import { useState } from "react";
import { cn } from "@lifeline/ui";
import type { StageWork } from "../stage";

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
export function CoverArt({ work, size = "player" }: { work: Pick<StageWork, "title" | "coverUrl" | "cover">; size?: "player" | "page" | "screen" | "strip" | "label" }) {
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
    return <img src={work.coverUrl} alt="" aria-hidden="true" onError={() => setFailed(work.coverUrl)} className={cn(shape, "image-edge shrink-0 rounded-lg object-cover shadow-lg", size === "label" && "rounded-full")} />;
  }
  return (
    <div aria-hidden="true" className={cn(shape, "bg-cover-missing text-muted-foreground flex shrink-0 items-center justify-center overflow-hidden rounded-lg border text-center shadow-lg", size === "strip" || size === "label" ? "p-0.5 text-2xs leading-tight" : size === "page" || size === "screen" ? "p-2 text-xs" : "p-3 text-sm", size === "label" && "rounded-full")}>
      <span className={cn("min-w-0", size === "strip" ? "line-clamp-3" : "line-clamp-5")}>{size === "label" ? initialsOf(work.title) : work.title}</span>
    </div>
  );
}

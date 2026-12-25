import { useState } from "react";
import { cn } from "@lifeline/ui";
import type { StageWork } from "../stage";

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

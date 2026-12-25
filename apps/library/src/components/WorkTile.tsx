import type { DateStr } from "@lifeline/core";
import { tileStatus, TileMoreButton, WorkTileFrame, type Pos } from "@lifeline/parts";
import { MoreHorizontal } from "lucide-react";
import { workType } from "../domain/workTypes";
import { Cover } from "./Cover";
import type { Work } from "../domain/types";
import { BoughtToggle, LikeToggle, ReadToggle } from "./QuickActions";
import { WorkActionsMenu } from "./WorkActions";
import { useByline } from "./AuthorNames";

/**
 * One Gallery tile, in the shared frame (`WorkTileFrame`, #799): the cover with
 * its slot number, the title, the byline and year, the status line ("Next:
 * chapter 12", "Read 5 Dec"…) and the stars; under it, always in view, Read,
 * Bought, the heart (Marks, ADR 0074) and ⋯. `next` is the work's next Part from
 * the Gallery's one shared read of Parts (`libraryParts.useNextParts`).
 */
export function WorkTile({ item, all, next, today, onOpen }: { item: Work; all: Work[]; next: Pos | null; today: DateStr; onOpen: (m: Work) => void }) {
  const def = workType(item.type);
  const who = useByline(item);
  return (
    <WorkTileFrame
      title={item.title}
      object={
        <span className="relative block overflow-hidden rounded-md border shadow-sm">
          <Cover item={item} size="fill" className="rounded-none border-0" />
          {item.slot > 0 && <span className="bg-primary text-primary-foreground text-2xs absolute top-1 left-1 rounded px-1.5 py-0.5 font-semibold tabular-nums shadow">#{item.slot}</span>}
        </span>
      }
      byline={who || undefined}
      year={item.year}
      status={tileStatus(item, { words: def.engagement, medium: def.parts, next, today })}
      rating={item.rating}
      onOpen={() => onOpen(item)}
      actions={
        <>
          <ReadToggle item={item} />
          <BoughtToggle item={item} />
          <LikeToggle item={item} />
        </>
      }
      more={
        <WorkActionsMenu
          item={item}
          all={all}
          trigger={
            <TileMoreButton>
              <MoreHorizontal className="size-4" />
            </TileMoreButton>
          }
        />
      }
    />
  );
}

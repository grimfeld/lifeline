import type { DateStr } from "@lifeline/core";
import { DrawnSleeve, tileStatus, TileMoreButton, WorkTileFrame, type TileRun } from "@lifeline/parts";
import { MoreHorizontal } from "lucide-react";
import { workType } from "../domain/workTypes";
import type { Work } from "../domain/types";
import { LikeAction, ListenedToggle } from "./Marks";
import { WorkActionsMenu } from "./WorkActions";

/**
 * One Gallery tile, in the shared frame (`WorkTileFrame`, #799): the work drawn as
 * a sleeve with its record showing (`DrawnSleeve`, #809), the record further out
 * while in progress; the title, the artist and year, the status line ("Next:
 * track 5", "Listened 5 Dec"…) and the stars; under it, always in view, Listened,
 * the heart (Marks, ADR 0035) and ⋯. `run` is the album's next Track from the
 * Gallery's one shared read of Parts (`discothequeParts.useTileRuns`).
 */
export function WorkTile({ item, run, today, onOpen }: { item: Work; run: TileRun | undefined; today: DateStr; onOpen: (m: Work) => void }) {
  const def = workType(item.type);
  return (
    <WorkTileFrame
      title={item.title}
      object={<DrawnSleeve title={item.title} coverUrl={item.coverUrl} out={item.engagement === "IN_PROGRESS"} />}
      byline={item.creator || undefined}
      year={item.year}
      status={tileStatus(item, { words: def.engagement, medium: def.parts, next: run?.next ?? null, today })}
      rating={item.rating}
      onOpen={() => onOpen(item)}
      actions={
        <>
          <ListenedToggle item={item} />
          <LikeAction item={item} />
        </>
      }
      more={
        <WorkActionsMenu
          item={item}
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

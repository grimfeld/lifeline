import type { DateStr } from "@lifeline/core";
import { DrawnPoster, tileStatus, TileMoreButton, WorkTileFrame, type TileRun } from "@lifeline/parts";
import { MoreHorizontal } from "lucide-react";
import { workType } from "../domain/workTypes";
import type { Work } from "../domain/types";
import { LikeAction, WatchedToggle } from "./Marks";
import { WorkActionsMenu } from "./WorkActions";

/**
 * One Gallery tile, in the shared frame (`WorkTileFrame`, #799): the work drawn as
 * a lit poster (`DrawnPoster`, #809), in progress with a strip of how far I am;
 * the title, the director and year, the status line ("Next: S2E4", "Watched
 * 5 Dec"…) and the stars; under it, always in view, Watched, the heart (Marks,
 * ADR 0035) and ⋯. `run` is the work's next Episode and strip from the Gallery's
 * one shared read of Parts (`cinemaParts.useTileRuns`).
 */
export function WorkTile({ item, run, today, onOpen }: { item: Work; run: TileRun | undefined; today: DateStr; onOpen: (m: Work) => void }) {
  const def = workType(item.type);
  return (
    <WorkTileFrame
      title={item.title}
      object={<DrawnPoster title={item.title} coverUrl={item.coverUrl} strip={run?.strip} />}
      byline={item.creator || undefined}
      year={item.year}
      status={tileStatus(item, { words: def.engagement, medium: def.parts, next: run?.next ?? null, today })}
      rating={item.rating}
      onOpen={() => onOpen(item)}
      actions={
        <>
          <WatchedToggle item={item} />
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

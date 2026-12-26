import type { DateStr } from "@lifeline/core";
import { DrawnCase, tileStatus, TileMoreButton, WorkTileFrame } from "@lifeline/parts";
import { MoreHorizontal } from "lucide-react";
import { workType } from "../domain/workTypes";
import type { Work } from "../domain/types";
import { WorkActionsMenu } from "./WorkActions";

/**
 * One Gallery tile, in the shared frame (`WorkTileFrame`, #799): the game drawn as
 * its case (`DrawnCase`, #813); the title, the developer and year and the status
 * line ("Playing", "Played 5 Dec"…); under it, always in view, ⋯, the menu its
 * Work page has. Games keep no Parts and no Marks.
 */
export function WorkTile({ item, today, onOpen }: { item: Work; today: DateStr; onOpen: (m: Work) => void }) {
  const def = workType(item.type);
  return (
    <WorkTileFrame
      title={item.title}
      object={<DrawnCase title={item.title} coverUrl={item.coverUrl} />}
      byline={item.creator || undefined}
      year={item.year}
      status={tileStatus(item, { words: def.engagement, today })}
      onOpen={() => onOpen(item)}
      actions={null}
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

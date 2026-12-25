import { DropdownMenuItem } from "@lifeline/ui";
import { ListOrdered } from "lucide-react";
import type { PartsKit, PartsWork } from "../kit";
import { attempt } from "./announce";

/**
 * A work's actions menu offers to track its Parts, as the Parts section's Track
 * button does; nothing when its medium has none or they are already tracked.
 */
export function TrackPartsItem<W extends PartsWork>({ kit, work }: { kit: PartsKit<W>; work: W }) {
  const medium = kit.config.mediumOf(work);
  if (!medium || work.partsTracked) return null;
  return (
    <DropdownMenuItem onClick={() => void attempt(() => kit.track(work))}>
      <ListOrdered /> Track {medium.parts}
    </DropdownMenuItem>
  );
}

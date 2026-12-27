import { cn, toast } from "@lifeline/ui";
import { TileAction } from "@lifeline/parts";
import { BookOpenCheck, Heart, ShoppingCart } from "lucide-react";
import { workType } from "../domain/workTypes";
import type { Work } from "../domain/types";
import { toggleDone, toggleOwned } from "../domain/rules";
import { patchWork } from "../data/repo";
import { finishOn } from "./WorkActions";

/**
 * The Library's one-click gestures (Shelf and Wanted list in CONTEXT.md), always in
 * view on the Gallery tile. Read toggles the Shelf — finishing frees the
 * Nightstand slot, undoing never takes it back. Bought toggles Wanted ⇄ Owned
 * and hides for Borrowed / Gone (those stay deliberate menu moves). Liked and
 * the stars are Marks (ADR 0074, as the Cinema's): neither moves the Shelf.
 */

/** Done ⇄ undone, from any shelf. */
export function ReadToggle({ item }: { item: Work }) {
  const def = workType(item.type);
  const done = item.engagement === "DONE";
  return (
    <TileAction
      label={done ? `${def.engagement.DONE} — click to undo` : `Mark ${def.engagement.DONE.toLowerCase()}`}
      pressed={done}
      className={cn(done && "text-success hover:text-success")}
      onPress={() => {
        if (!done) finishOn(item, `${item.title} — ${def.engagement.DONE.toLowerCase()}.`)();
        else {
          void patchWork(item, toggleDone(item));
          toast.success(`${item.title} — back on the shelf`);
        }
      }}
    >
      <BookOpenCheck className="size-4" />
    </TileAction>
  );
}

/** The heart. */
export function LikeToggle({ item }: { item: Work }) {
  return (
    <TileAction label={item.liked ? "Liked — click to unlike" : "Like"} pressed={item.liked} className={cn(item.liked && "text-love-tile hover:text-love-tile")} onPress={() => void patchWork(item, { liked: !item.liked })}>
      <Heart className={cn("size-4", item.liked && "fill-current")} />
    </TileAction>
  );
}

/** Wanted ⇄ Owned in one click; nothing at all for Borrowed / Gone. */
export function BoughtToggle({ item }: { item: Work }) {
  if (item.acquisition !== "WANTED" && item.acquisition !== "OWNED") return null;
  const owned = item.acquisition === "OWNED";
  return (
    <TileAction
      label={owned ? "Owned — click to undo" : "Bought it"}
      pressed={owned}
      className={cn(owned && "text-warning hover:text-warning")}
      onPress={() => {
        void patchWork(item, toggleOwned(item));
        toast.success(owned ? `${item.title} — back on the wish list` : `${item.title} — owned.`);
      }}
    >
      <ShoppingCart className="size-4" />
    </TileAction>
  );
}

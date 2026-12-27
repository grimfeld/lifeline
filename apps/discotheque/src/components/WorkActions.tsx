import { todayStr } from "@lifeline/core";
import { useState } from "react";
import { Button, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger, Tip, toast, toastWithAnotherDay } from "@lifeline/ui";
import { BookOpenCheck, Check, Eye, ListPlus, MoreHorizontal, Play, Trash2, X } from "lucide-react";
import { TrackPartsItem } from "@lifeline/parts";
import { workType } from "../domain/workTypes";
import type { Work } from "../domain/types";
import { abandon, finish, start, unfinish, type Patch } from "../domain/rules";
import { correctDay, deleteWork, patchWork } from "../data/repo";
import { discothequeParts } from "../parts";
import { AddToPlaylistDialog } from "./AddToPlaylistDialog";

/** Applies a transition patch to an item and toasts. A plain function, not a hook. */
export function actOn(item: Work) {
  return (label: string, patch: Patch) => () => {
    void patchWork(item, patch);
    toast.success(label);
  };
}

/**
 * Finishes an item, stamped today, and toasts with Another day (ADR 0142): the
 * day can be put right at once, through the App's operation for correcting it.
 * Every finish outside the finish sheet and its stars step goes through it.
 */
export function finishOn(item: Work, label: string) {
  return () => {
    const today = todayStr();
    void patchWork(item, finish(today));
    toastWithAnotherDay(label, { title: item.title, day: today, correct: (day) => correctDay(item, "finishedOn", day) });
  };
}

/**
 * The full transition set for one item, as a dropdown. Shared by the tile,
 * the Peek, the cards and the Work page so all offer exactly the same actions.
 */
export function WorkActionsMenu({ item, onDeleted, onOpenChange, trigger }: { item: Work; onDeleted?: () => void; onOpenChange?: (open: boolean) => void; trigger?: React.ReactNode }) {
  const def = workType(item.type);
  const reading = item.engagement === "IN_PROGRESS";
  const done = item.engagement === "DONE" || item.engagement === "ABANDONED";
  const act = actOn(item);
  const [playlistOpen, setPlaylistOpen] = useState(false);

  return (
    <>
    <DropdownMenu onOpenChange={onOpenChange}>
      {trigger ? (
        <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
      ) : (
        <Tip label="More actions">
          <DropdownMenuTrigger asChild>
            <Button size="icon-sm" variant="ghost" className="shrink-0">
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
        </Tip>
      )}
      <DropdownMenuContent align="end">
        {!reading && !done && (
          <DropdownMenuItem onClick={act(`${def.engagement.IN_PROGRESS}…`, start())}>
            <Play /> {def.startVerb}
          </DropdownMenuItem>
        )}
        {item.engagement !== "DONE" && (
          <DropdownMenuItem onClick={finishOn(item, def.engagement.DONE)}>
            <Eye /> Mark {def.engagement.DONE.toLowerCase()}
          </DropdownMenuItem>
        )}
        {reading && (
          <>
            <DropdownMenuItem onClick={finishOn(item, def.engagement.DONE)}>
              <Check /> {def.finishVerb}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={act("Abandoned", abandon())}>
              <X /> Abandon
            </DropdownMenuItem>
          </>
        )}
        {done && (
          <DropdownMenuItem onClick={act("Back to unstarted", { ...unfinish(), startedOn: "" })}>
            <BookOpenCheck /> Mark {def.engagement.UNSTARTED.toLowerCase()} again
          </DropdownMenuItem>
        )}
        <TrackPartsItem kit={discothequeParts} work={item} />
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => setPlaylistOpen(true)}>
          <ListPlus /> Add to playlist…
        </DropdownMenuItem>
        <DropdownMenuItem
          variant="destructive"
          onClick={() => {
            void deleteWork(item.id);
            toast.success("Deleted");
            onDeleted?.();
          }}
        >
          <Trash2 /> Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
    <AddToPlaylistDialog item={item} open={playlistOpen} onOpenChange={setPlaylistOpen} />
    </>
  );
}

import { todayStr } from "@lifeline/core";
import { Button, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger, Tip, toast, toastWithAnotherDay } from "@lifeline/ui";
import { ArrowDownToLine, BookOpenCheck, Check, MoreHorizontal, Play, ShoppingCart, Square, Trash2, X } from "lucide-react";
import { TrackPartsItem } from "@lifeline/parts";
import { workType } from "../domain/workTypes";
import type { Work } from "../domain/types";
import { abandon, acquire, evict, finish, freeSlotsOf, isBuySignal, promote, release, reshelve, start, type Patch } from "../domain/rules";
import { correctDay, deleteWork, patchWork } from "../data/repo";
import { libraryParts } from "../parts";

/** Applies a transition patch to an item and toasts. A plain function, not a hook. */
export function actOn(item: Work) {
  return (label: string, patch: Patch) => () => {
    void patchWork(item, patch);
    toast.success(label);
  };
}

/**
 * Finishes an item, stamped today, and toasts with Another day (ADR 0142): the
 * day can be put right at once, through the Library's operation for correcting
 * it (never the slot: correcting is not finishing). Every finish outside the
 * finish sheet goes through it.
 */
export function finishOn(item: Work, label: string) {
  return () => {
    const today = todayStr();
    void patchWork(item, finish(today));
    toastWithAnotherDay(label, { title: item.title, day: today, correct: (day) => correctDay(item, "finishedOn", day) });
  };
}

/**
 * The full transition set for one item, as a dropdown. Shared by the list row,
 * the tile, the Peek and the Work page so all offer exactly the same actions.
 */
export function WorkActionsMenu({ item, all, onDeleted, onOpenChange, trigger }: { item: Work; all: Work[]; onDeleted?: () => void; onOpenChange?: (open: boolean) => void; trigger?: React.ReactNode }) {
  const def = workType(item.type);
  const slotted = item.slot > 0;
  const free = freeSlotsOf(all, item.type);
  const buy = isBuySignal(item);
  const reading = item.engagement === "IN_PROGRESS";
  const done = item.engagement === "DONE" || item.engagement === "ABANDONED";
  const act = actOn(item);

  return (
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
        {slotted ? (
          <>
            {buy && (
              <DropdownMenuItem onClick={act("Got it", acquire("OWNED"))}>
                <ShoppingCart /> Got it (owned)
              </DropdownMenuItem>
            )}
            {!reading && (
              <DropdownMenuItem onClick={act(`${def.engagement.IN_PROGRESS}…`, start())}>
                <Play /> {def.startVerb}
              </DropdownMenuItem>
            )}
            <DropdownMenuItem onClick={finishOn(item, "Slot freed")}>
              <Check /> {def.finishVerb}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={act("Abandoned — slot freed", abandon())}>
              <X /> Abandon
            </DropdownMenuItem>
            <DropdownMenuItem onClick={act("Back to the backlog", evict())}>
              <Square /> Back to backlog
            </DropdownMenuItem>
          </>
        ) : (
          <>
            {!done && (
              <DropdownMenuItem disabled={free.length === 0} onClick={act(`Slot ${free[0]} taken`, promote(free[0]!))}>
                <ArrowDownToLine /> Slot it{free.length === 0 ? " (full)" : ""}
              </DropdownMenuItem>
            )}
            {item.acquisition === "WANTED" && (
              <DropdownMenuItem onClick={act("Owned", acquire("OWNED"))}>
                <ShoppingCart /> Got it (owned)
              </DropdownMenuItem>
            )}
            {done && (
              <DropdownMenuItem onClick={act("Back to unstarted", reshelve())}>
                <BookOpenCheck /> Mark {def.engagement.UNSTARTED.toLowerCase()} again
              </DropdownMenuItem>
            )}
          </>
        )}
        <TrackPartsItem kit={libraryParts} work={item} />
        <DropdownMenuSeparator />
        {item.acquisition !== "GONE" && (
          <DropdownMenuItem onClick={act("Gone", release())}>
            <X /> Gone (sold / returned / given away)
          </DropdownMenuItem>
        )}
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
  );
}

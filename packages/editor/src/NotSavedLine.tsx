import { Button, cn, useNarrow } from "@lifeline/ui";
import { CircleAlert } from "lucide-react";

/** The line's height (`min-h-12`), in px: on a phone it stacks on the writing row, and the caret clears both. */
export const NOT_SAVED_LINE_HEIGHT = 48;

/** What the editor needs to say a page isn't saved: how to try the save again. */
export interface NotSaved {
  /** Tries the save again, from the queue the editor already keeps (`DocumentEditor`'s `flush`). */
  onTryNow: () => void;
}

/**
 * **Not saved yet**, with **Try now**: kept above the writing row for as long as
 * the page's save is failing (spec #897), and gone once it lands. Being offline
 * isn't this: the page is saved on the device (`saveQueue`).
 *
 * Not a `role="status"` of its own: it mounts already filled, which a screen
 * reader may never announce. `DocumentEditor` keeps one region mounted from
 * the start and fills it while this shows.
 */
export function NotSavedLine({ onTryNow, className, ...rest }: NotSaved & React.ComponentProps<"div">) {
  // Thumb-sized in a narrow container, as the writing row's Done is.
  const narrow = useNarrow();
  return (
    // A tap on Try now leaves the caret where it is, as the writing row's keys do.
    <div {...rest} onPointerDown={(e) => e.preventDefault()} onMouseDown={(e) => e.preventDefault()} data-not-saved="" className={cn("flex min-h-12 min-w-0 shrink-0 items-center gap-2 border-t px-1", className)}>
      <CircleAlert className="text-destructive size-4 shrink-0" aria-hidden />
      <span className="min-w-0 flex-1 truncate text-sm font-medium">Not saved yet</span>
      <Button type="button" variant="outline" size={narrow ? "touch" : "sm"} className="shrink-0" onClick={onTryNow}>
        Try now
      </Button>
    </div>
  );
}

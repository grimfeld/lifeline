import { useCallback, useRef, useState } from "react";
import { todayStr, type DateStr } from "@lifeline/core";
import { Button, cn, Sheet, SheetContent, SheetTitle, toast, useNarrow, usePhone } from "@lifeline/ui";
import { MarksControls, ReviewEditor } from "./Marks";
import { CoverArt } from "./CoverArt";
import { WorkDayField } from "./WorkDayField";

/**
 * What an App hands the stage for a medium whose finish opens the finish
 * sheet (a book, a comic, a manga, a film, a series, an album). A medium
 * without one (a game) finishes from the stage as its App does, toast and all.
 */
export interface StageFinish {
  /** The App's word for finished: "Read", "Watched", "Listened". */
  done: string;
  /** The Marks and the Review as they stand when it is finished. */
  liked: boolean;
  rating: number;
  review: string;
  /** The App's finish, as its actions menu runs it, without the toast: the sheet says it. A slotted work frees its slot. */
  finish(): Promise<void>;
  /** The App's undo of Done: in progress again with its started day kept; a freed Nightstand slot stays free. */
  undo(): Promise<void>;
  /** Set the heart, the stars or the Review (`body`), on the work as its Peek does. */
  patch(p: { liked?: boolean; rating?: number; body?: string }): Promise<void>;
  /** Move the finish to another day: the App's operation for correcting its Finished day (ADR 0142), with its refusals. */
  correct(day: DateStr): Promise<void>;
}

/**
 * The finish sheet (ADR 0140): opened only by finishing a work from the
 * stage. The day it was finished on (today), which can be moved to another
 * day there through the App's operation, a refusal shown under it; the heart,
 * the stars and the Review, then **Not done yet**, which
 * runs the App's undo of Done, and Close, which keeps whatever was set. Both
 * save a Review still being written first; refused, the sheet stays open. It
 * rises from the bottom on a phone, at the phone's width; with reduced motion
 * it appears without sliding (globals.css).
 */
export function FinishSheet({
  work,
  open,
  onClose,
  onNotDone,
}: {
  work: { title: string; coverUrl: string; cover: "portrait" | "square"; sheet: StageFinish };
  open: boolean;
  onClose: () => void;
  onNotDone: () => void;
}) {
  const phone = usePhone();
  const narrow = useNarrow();
  const { sheet } = work;
  // The work has left what the App hands the stage, so the sheet keeps what was set itself.
  const [marks, setMarks] = useState({ liked: sheet.liked, rating: sheet.rating, body: sheet.review });
  const saved = useRef(marks);
  // Finished today as the sheet opens; the day the App last accepted after that.
  const [day, setDay] = useState<DateStr>(todayStr);
  const correct = async (d: DateStr) => {
    await sheet.correct(d);
    setDay(d);
  };
  // Shown at once; a refused save puts back what is stored, says why and rejects.
  const set = async (p: Partial<typeof marks>) => {
    setMarks((m) => ({ ...m, ...p }));
    try {
      await sheet.patch(p);
      saved.current = { ...saved.current, ...p };
    } catch (e) {
      // Only what still shows the refused value: a later change stands.
      const stored = <K extends keyof typeof marks>(m: typeof marks, k: K) => (k in p && m[k] === p[k] ? saved.current[k] : m[k]);
      setMarks((m) => ({ liked: stored(m, "liked"), rating: stored(m, "rating"), body: stored(m, "body") }));
      toast.error((e as Error).message || "That didn't work");
      throw e;
    }
  };
  const draft = useRef<string | undefined>(undefined);
  const hearDraft = useCallback((d: string | undefined) => void (draft.current = d), []);
  // An emptied draft isn't saved: only Save clears a Review.
  const leave = async (then: () => void) => {
    const body = draft.current;
    if (body?.trim() && body.trim() !== saved.current.body.trim()) {
      try {
        await set({ body });
      } catch {
        return;
      }
      toast.success("Review saved");
    }
    then();
  };
  const size = narrow ? "touch" : "default";
  return (
    <Sheet open={open} onOpenChange={(o) => !o && void leave(onClose)}>
      <SheetContent side={phone ? "bottom" : "right"} aria-describedby={undefined} className={cn("gap-4 p-4", !phone && "sm:max-w-md")}>
        <div className="flex min-w-0 items-center gap-3">
          <CoverArt work={work} size="strip" />
          <div className="min-w-0 flex-1">
            <SheetTitle className="line-clamp-3 p-0 text-base font-semibold wrap-anywhere">{work.title}</SheetTitle>
            <WorkDayField label={sheet.done} value={day} onCorrect={correct} required showLabel />
          </div>
        </div>
        <MarksControls liked={marks.liked} rating={marks.rating} touch={narrow} onChange={(p) => void set(p).catch(() => {})} />
        <ReviewEditor body={marks.body} touch={narrow} onSave={(body) => set({ body })} onDraft={hearDraft} />
        <div className="flex flex-wrap justify-end gap-2">
          <Button size={size} variant="outline" onClick={() => void leave(onNotDone)}>
            Not done yet
          </Button>
          <Button size={size} onClick={() => void leave(onClose)}>
            Close
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}

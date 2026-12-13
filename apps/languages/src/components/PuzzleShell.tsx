import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button, Card, CardContent, cn, FocusMode, toast } from "@lifeline/ui";
import { Play, X } from "lucide-react";
import type { Puzzle, PuzzleKind } from "../domain/types";
import { FORMAT_LABEL, giveUpPuzzle, openDailyPuzzle, openReplayPuzzle, type Played, type TodaysPuzzle } from "../data/puzzles";

/**
 * What every Puzzle player shares (ADR 0106): the header row, the end card
 * and giving up. Each format brings only its own board.
 */

/** What a player is handed: the Puzzle, its Topic's name, and where Back and "Practise now" go. */
export interface PlayerProps {
  puzzle: Puzzle;
  topicName: string;
  onBack: () => void;
  onPractise: () => void;
}

/** A finished daily's Tally that failed to fire: the outcome stands, the Habit missed it. */
export function tallied(p: Played): void {
  if (p.tallyError) toast.error(p.tallyError);
}

/** Give up: the Puzzle ends unsolved, its answers shown. */
export async function giveUp(puzzle: Puzzle): Promise<void> {
  try {
    tallied(await giveUpPuzzle(puzzle.id));
  } catch (err) {
    toast.error(`Couldn't give up: ${(err as Error).message}`);
  }
}

/**
 * A player's frame, in **focus mode** (#759, as a Practice is): the Module's
 * chrome steps aside, "Topic · format" and Close sit on top, the board scrolls,
 * and what is played with (`foot`: the keyboard and the buttons) stays at the
 * foot, above the Phone bar, under the thumb.
 */
export function PuzzleShell({ puzzle, topicName, onBack, foot, children }: Pick<PlayerProps, "puzzle" | "topicName" | "onBack"> & { foot?: ReactNode; children: ReactNode }) {
  return (
    <FocusMode>
      <div role="region" aria-label={`${topicName} · ${FORMAT_LABEL[puzzle.format]} puzzle`} className="flex h-full min-h-0 flex-col">
        <div className="bg-sidebar text-sidebar-foreground flex shrink-0 items-center justify-between gap-2 border-b px-2 py-1.5 text-sm">
          <span className="min-w-0 flex-1 truncate pl-2">
            {topicName} · {FORMAT_LABEL[puzzle.format]}
          </span>
          <Button size="sm" variant="ghost" className="shrink-0" aria-label="Close puzzle" onClick={onBack}>
            <X /> Close
          </Button>
        </div>
        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto p-4 cq-md:p-6">
          <div className="mx-auto grid w-full max-w-xl content-start gap-4">{children}</div>
        </div>
        {foot && (
          <div className="bg-background shrink-0 border-t px-4 py-3">
            <div className="mx-auto grid w-full max-w-xl gap-3">{foot}</div>
          </div>
        )}
      </div>
    </FocusMode>
  );
}

/** The end: how it went, the material in full, and a way to practise it. */
export function PuzzleEnd({ puzzle, status, onPractise, onBack, children }: Pick<PlayerProps, "puzzle" | "onPractise" | "onBack"> & { status: string; children: ReactNode }) {
  // The foot (and the control focused in it) is gone once a Puzzle ends: focus moves to the end screen.
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => end.current?.focus({ preventScroll: true }), []);
  return (
    <Card className="py-0">
      <CardContent ref={end} tabIndex={-1} className="grid gap-3 px-4 py-4 outline-none">
        <span className={cn("text-sm font-medium", puzzle.outcome === "solved" ? "text-success" : "text-muted-foreground")}>{status}</span>
        {children}
        <p className="text-muted-foreground text-xs">Playing never changes when anything comes back: only a practice does.</p>
        <div className="flex flex-wrap gap-2 pt-1">
          <Button className="flex-1" onClick={onPractise}>
            <Play /> Practise now
          </Button>
          <Button variant="outline" onClick={onBack}>
            Back
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

const rowKey = (row: TodaysPuzzle) => `${row.topic.id}|${row.format}`;

/**
 * Opening a row of today's Puzzles: its daily — the one already opened, else
 * drawn now — or a replay. `onOpened` takes the Puzzle there; a Topic with
 * nothing to draw, or a failure, says so in a toast.
 */
export function usePuzzleOpener(onOpened: (p: Puzzle) => void): { open: (row: TodaysPuzzle, kind?: PuzzleKind) => Promise<void>; busy: (row: TodaysPuzzle) => boolean } {
  const [opening, setOpening] = useState("");
  async function open(row: TodaysPuzzle, kind: PuzzleKind = "daily") {
    if (kind === "daily" && row.puzzle) return onOpened(row.puzzle);
    setOpening(rowKey(row));
    try {
      const p = await (kind === "daily" ? openDailyPuzzle : openReplayPuzzle)(row.topic.id, row.format);
      if (p) onOpened(p);
      else toast.error(`${row.topic.name} has nothing to build a puzzle from${kind === "daily" ? " today" : ""}.`);
    } catch (e) {
      toast.error(`Couldn't open the ${kind === "daily" ? "puzzle" : "replay"}: ${(e as Error).message}`);
    } finally {
      setOpening("");
    }
  }
  return { open, busy: (row) => opening === rowKey(row) };
}

import { useState } from "react";
import { Link } from "react-router";
import { formatHuman, todayStr, type DateStr } from "@lifeline/core";
import { Button } from "@lifeline/ui";
import { agoLabel, remember } from "../domain/remember";
import { memoryHref, type Memory } from "../domain/types";
import { MemoryPhoto } from "./MemoryPhoto";

/**
 * Today's Remember over `memories`: what it brings back (nothing without an
 * earlier Memory), and Another. The same pick wherever it shows.
 */
export function useRemember(memories: readonly Memory[]) {
  // Another's step, in memory for the current date only: a new date starts over.
  const [another, setAnother] = useState({ date: "", step: 0 });
  const today = todayStr();
  const step = another.date === today ? another.step : 0;
  return { today, recalled: remember(memories, today, step), next: () => setAnother({ date: today, step: step + 1 }) };
}

type Props = {
  recalled: NonNullable<ReturnType<typeof remember>>;
  today: DateStr;
  onAnother: () => void;
  /** Another at thumb size, on a phone. */
  touch?: boolean;
};

/** The Memory Remember brought back: its photo (or title), date, how long ago, and Another. */
export function Remembered({ recalled: { memory, another }, today, onAnother, touch }: Props) {
  return (
    <div className="flex min-w-0 items-start gap-3">
      <Link to={memoryHref(memory.id)} aria-hidden tabIndex={-1} className="block w-20 shrink-0">
        <MemoryPhoto
          body={memory.body}
          className="size-20 rounded-md"
          onMissing={() => (
            <span className="bg-muted flex size-20 items-center justify-center rounded-md p-1 text-center text-xs">
              <span className="line-clamp-3 min-w-0 break-words">{memory.title}</span>
            </span>
          )}
        />
      </Link>
      <div className="grid min-w-0 gap-0.5">
        <Link to={memoryHref(memory.id)} className="min-w-0 break-words font-medium hover:underline">
          {memory.title}
        </Link>
        <span className="text-muted-foreground text-xs">
          {formatHuman(memory.date)} · {agoLabel(memory.date, today)}
        </span>
        {another && (
          <Button type="button" variant="outline" size={touch ? "touch" : "sm"} className="mt-1 w-fit" onClick={onAnother}>
            Another
          </Button>
        )}
      </div>
    </div>
  );
}

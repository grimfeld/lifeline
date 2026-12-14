import { Button, cn } from "@lifeline/ui";
import { X } from "lucide-react";
import type { PracticeProgress } from "../domain/practiceProgress";

/** Done of the total as a thin bar: what the strip's count says, at a glance. */
function Bar({ done, total, className }: { done: number; total: number; className?: string }) {
  const pct = total ? Math.round((done / total) * 100) : 0;
  return (
    <div
      role="progressbar"
      aria-label="Practice progress"
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={done}
      aria-valuetext={`${done} of ${total}`}       className={cn("bg-muted h-1.5 overflow-hidden rounded-full", className)}
    >
      <div className="bg-primary h-full rounded-full transition-[width]" style={{ width: `${pct}%` }} />
    </div>
  );
}

/**
 * A Practice's strip in focus mode (#752, the prototype's variant B, the Topic
 * board): Stop, the count done of the total, the bar, the progress per Topic and
 * this practice's passed and failed so far, down the side. Narrow (a phone, a
 * narrow Window), it folds to one line on top: Stop, the bar, the count.
 */
export function PracticeStrip({ progress, topicName, narrow, onStop }: { progress: PracticeProgress; topicName: (id: string) => string; narrow: boolean; onStop: () => void }) {
  const { done, total, passed, failed, topics } = progress;
  const stop = (
    <Button size="sm" variant="ghost" className="shrink-0 justify-self-start" onClick={onStop}>
      <X /> Stop
    </Button>
  );
  if (narrow)
    return (
      <section aria-label="This practice" className="bg-sidebar text-sidebar-foreground flex shrink-0 items-center gap-3 border-b px-2 py-1.5">
        {stop}
        <Bar done={done} total={total} className="min-w-0 flex-1" />
        <span className="shrink-0 pr-2 text-sm font-medium tabular-nums">
          {done} / {total}
        </span>
      </section>
    );
  return (
    <section aria-label="This practice" className="bg-sidebar text-sidebar-foreground grid w-56 shrink-0 content-start gap-4 overflow-y-auto border-r p-4">
      {stop}
      <p className="tabular-nums">
        <span className="text-3xl font-semibold">{done}</span>
        <span className="text-muted-foreground text-xl"> / {total}</span>
      </p>
      <Bar done={done} total={total} />
      {topics.length > 0 && (
        <ul aria-label="Progress by topic" className="text-muted-foreground grid gap-1 text-sm">
          {topics.map((t) => (
            <li key={t.topicId} className="flex min-w-0 items-baseline gap-2">
              <span className="min-w-0 flex-1 truncate">{topicName(t.topicId)}</span>
              <span className="shrink-0 tabular-nums">
                {t.done} of {t.total}
              </span>
            </li>
          ))}
        </ul>
      )}
      <p className="text-sm">
        This practice: <span className="tabular-nums">{passed}</span> passed · <span className="tabular-nums">{failed}</span> failed
      </p>
    </section>
  );
}

import { useEffect, useMemo, useRef } from "react";
import { Button, Card, CardContent } from "@lifeline/ui";
import { Check, X } from "lucide-react";
import { practiceSummary } from "../domain/practiceSummary";
import type { PracticeResult } from "../domain/practiceProgress";
import type { Material, Recall } from "../domain/types";

function whenLabel(d: Date, now: Date): string {
  const mins = Math.round((d.getTime() - now.getTime()) / 60_000);
  if (mins < 60) return `in ${Math.max(1, mins)} min`;
  const sameDay = d.toDateString() === now.toDateString();
  const time = d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
  if (sameDay) return `at ${time}`;
  const days = Math.round((new Date(d.toDateString()).getTime() - new Date(now.toDateString()).getTime()) / 86_400_000);
  return days === 1 ? "tomorrow" : `in ${days} days`;
}

/**
 * The end summary (#752, the prototype's variant B): what a Practice that ran
 * out came to, drawn from its own grades and stored nowhere. Passed and failed
 * in total and per Topic, the Leeches met, when the next Prompts are due. No
 * score, streak or time (ADR 0106). **Practise more** only while something is
 * still due or new today; **Done** goes back where the Practice started.
 * The summary is worked out here, once it shows, not on every grade. Focus
 * moves to its heading as it replaces the grade buttons.
 */
export function PracticeEnd({ results, items, recalls, topicName, leechText, now, newWaiting, canPractiseMore, onMore, onDone }: {
  /** This Practice's own grades. */
  results: readonly PracticeResult[];
  items: Material[];
  recalls: Recall[];
  topicName: (id: string) => string;
  /** A Leech's question, as the Topic's Leeches list shows it. */
  leechText: (itemId: string, slot: string) => string;
  now: Date;
  /** New Prompts waiting beyond today's cap. */
  newWaiting: number;
  canPractiseMore: boolean;
  onMore: () => void;
  onDone: () => void;
}) {
  const summary = useMemo(() => practiceSummary({ results, items, recalls, now }), [results, items, recalls, now]);
  const { passed, failed, topics, leeches, nextDue } = summary;
  const practised = passed + failed > 0;
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  return (
    <Card className="py-0">
      <CardContent className="grid gap-4 px-6 py-6">
        <h2 ref={heading} tabIndex={-1} className="text-lg font-semibold break-words outline-none">
          {practised ? (
            <>
              Practice done · <span className="tabular-nums">{passed}</span> passed, <span className="tabular-nums">{failed}</span> failed
            </>
          ) : (
            "Nothing to practise right now."
          )}
        </h2>
        {practised && (
          <ul aria-label="Results by topic" className="grid gap-1.5 text-sm">
            {topics.map((t) => (
              <li key={t.topicId} className="flex min-w-0 items-baseline gap-3">
                <span className="min-w-0 flex-1 truncate font-medium">{topicName(t.topicId)}</span>
                <span className="flex shrink-0 items-center gap-1 tabular-nums">
                  {t.passed}
                  <Check aria-hidden className="size-4" />
                  <span className="sr-only"> passed,</span> {t.failed}
                  <X aria-hidden className="size-4" />
                  <span className="sr-only"> failed</span>
                </span>
              </li>
            ))}
          </ul>
        )}
        <div className="text-muted-foreground grid gap-1 text-sm break-words">
          {leeches.length > 0 && <p>Leeches met: {leeches.map((l) => leechText(l.itemId, l.slot)).join(", ")}</p>}
          {nextDue ? (
            <p>
              Next due {whenLabel(nextDue.at, now)} (<span className="tabular-nums">{nextDue.count}</span>)
            </p>
          ) : (
            <p>Nothing is due after this.</p>
          )}
          {newWaiting > 0 && !canPractiseMore && <p>{newWaiting} new waiting — today's new cap is used.</p>}
        </div>
        <div className="flex flex-wrap gap-3">
          {canPractiseMore && (
            <Button variant="outline" onClick={onMore}>
              Practise more
            </Button>
          )}
          <Button onClick={onDone}>Done</Button>
        </div>
      </CardContent>
    </Card>
  );
}

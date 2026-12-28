import { Button, Tip, cn } from "@lifeline/ui";
import { matchesTagFilter, todayStr, useTagFilter } from "@lifeline/core";
import { Check, Repeat } from "lucide-react";
import { dueItems } from "../domain/occurrences";
import { setCompleted, useOverrides, useTasks } from "../data/repo";
import { tickWithAnotherDay } from "../tick";

/** Card: today's tasks (overdue one-time tasks included), tick-off inline. */
export function TodayTasksCard() {
  const tasks = useTasks();
  const overrides = useOverrides();
  const filter = useTagFilter();
  const today = todayStr();
  // Lapsed Occurrences stay behind on their day (ADR 0036): a recurring task
  // shows up here once, for the Occurrence it is on — however old.
  const items = dueItems(tasks, overrides, today).filter((i) => matchesTagFilter(i.task.tags, filter));
  const open = items.filter((i) => !i.completedOn);
  const done = items.filter((i) => i.completedOn);

  if (items.length === 0) {
    return (
      <div className="text-muted-foreground flex h-full items-center justify-center text-sm">
        No tasks today.
      </div>
    );
  }

  return (
    <ul className="grid content-start gap-1 overflow-y-auto">
      {[...open, ...done].map((item) => (
        <li key={item.itemId} className="flex items-center gap-2 rounded-md px-1 py-0.5">
          <Tip label={item.completedOn ? `Mark ${item.task.title} not done` : `Mark ${item.task.title} done`}>
            <Button
              size="icon-xs"
              variant={item.completedOn ? "default" : "outline"}
              className="shrink-0 rounded-full"
              onClick={() => void (item.completedOn ? setCompleted(item.itemId, null) : tickWithAnotherDay({ itemId: item.itemId, title: item.task.title }))}
            >
              <Check />
            </Button>
          </Tip>
          <span
            className={cn("truncate text-sm", item.completedOn && "text-muted-foreground line-through")}
          >
            {item.task.title}
          </span>
          {item.recurring && <Repeat className="text-muted-foreground size-3 shrink-0" />}
          {!item.completedOn && item.date! < today && (
            <span className="text-destructive ml-auto shrink-0 text-xs">overdue</span>
          )}
        </li>
      ))}
    </ul>
  );
}

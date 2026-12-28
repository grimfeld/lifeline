import { useState } from "react";
import {
  Button,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@lifeline/ui";
import { pickLinked, todayStr, type DateStr } from "@lifeline/core";
import type { CommandDef, CommandDialogProps } from "@lifeline/core";
import { Check, ClipboardCheck, Plus } from "lucide-react";
import { ChoreDialog } from "./components/ChoreDialog";
import { tickWithAnotherDay } from "./tick";
import { addChore, allChores, lastDoneMap, moveChoreTick, useChores, useCompletions } from "./data/repo";
import { readSchedule, SCHEDULE_HINT } from "./domain/readSchedule";
import { describeSchedule } from "./domain/schedule";
import { dueState } from "./domain/schedule";

function AddChoreCommandDialog({ open, onOpenChange, initial }: CommandDialogProps) {
  return <ChoreDialog open={open} onOpenChange={onOpenChange} initial={initial} />;
}

function CompleteChoreCommandDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const chores = useChores();
  const completions = useCompletions();
  const [done, setDone] = useState<string[]>([]);
  const today = todayStr();
  const last = lastDoneMap(completions);

  const due = chores
    .filter((c) => c.status === "active")
    .map((c) => ({ chore: c, due: dueState(c, last.get(c.id) ?? null, today) }))
    .filter((r) => r.due.state === "overdue" || r.due.state === "due-today");

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Complete a chore</DialogTitle>
        </DialogHeader>
        {due.length === 0 ? (
          <p className="text-muted-foreground text-sm">Nothing due. Enjoy it.</p>
        ) : (
          <ul className="grid gap-1">
            {due.map(({ chore }) => (
              <li key={chore.id}>
                <Button
                  variant="ghost"
                  className="w-full justify-start"
                  disabled={done.includes(chore.id)}
                  onClick={() => {
                    setDone((d) => [...d, chore.id]);
                    void tickWithAnotherDay(chore);
                  }}
                >
                  <Check className={done.includes(chore.id) ? "" : "opacity-30"} />
                  {chore.title}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}

export const choreCommands: CommandDef[] = [
  {
    id: "chores.add",
    title: "Add chore",
    keywords: ["new", "create", "chore"],
    icon: Plus,
    dialog: AddChoreCommandDialog,
    args: [
      { key: "title", label: "Title", kind: "text", required: true },
      { key: "schedule", label: "Schedule", kind: "json", required: true, hint: SCHEDULE_HINT },
      { key: "anchorDate", label: "First due", kind: "date", hint: "Interval chores only: the day the first cycle is due. Defaults to today." },
      { key: "tags", label: "Tags", kind: "list" },
    ],
    returnsDocument: true,
    async invoke(a) {
      const schedule = readSchedule(a.schedule);
      const id = await addChore({
        title: a.title as string,
        schedule,
        anchorDate: schedule.kind === "interval" ? ((a.anchorDate as string | undefined) ?? todayStr()) : null,
        tags: (a.tags as string[] | undefined) ?? [],
      });
      return { id, message: `Added chore “${a.title}” (${describeSchedule(schedule)})` };
    },
  },
  {
    id: "chores.complete",
    title: "Complete a chore",
    keywords: ["done", "tick", "finish"],
    icon: ClipboardCheck,
    dialog: CompleteChoreCommandDialog,
  },
  {
    // For Claude and Macros only (ADR 0142): headless, so the palette lists no entry of its own.
    id: "chores.move-tick",
    title: "Move a chore's tick",
    keywords: ["day", "date", "correct", "backdate", "tick", "chore"],
    agentDescription:
      "Moves a chore's tick from the day it was done on to another day, as its Peek does, keeping the tick's record. No day after today, and never onto a day the chore already has a tick on. The chore's next due day follows. A refusal changes nothing.",
    args: [
      { key: "chore", label: "Chore", kind: "text", required: true, hint: "Id or exact name of an existing chore." },
      { key: "from", label: "Done on", kind: "date", required: true, hint: "YYYY-MM-DD: the day the tick is on now." },
      { key: "to", label: "Move to", kind: "date", required: true, hint: "YYYY-MM-DD, today at the latest." },
    ],
    returnsDocument: true,
    async invoke(a) {
      const chores = await allChores();
      const id = pickLinked({ key: "chore", label: "Chore", kind: "link" }, String(a.chore ?? ""), chores);
      const from = a.from as DateStr;
      const to = a.to as DateStr;
      let chore;
      try {
        chore = await moveChoreTick(id, from, to);
      } catch (e) {
        throw new Error(`${(e as Error).message} Nothing was changed.`);
      }
      return { id, message: `${chore.title}: done on ${to}, not ${from}` };
    },
  },
];

import { useId, useState } from "react";
import { Button, CommitField, EstimatePicker, Field, TagInput, toast, useCommitDraft, usePushFlow } from "@lifeline/ui";
import { formatHuman, normalizeTag, pushSurfaceItem, todayStr, useTagVocabulary, type Document, type PeekProps } from "@lifeline/core";
import { PeopleField } from "@lifeline/editor";
import { WorkDayField } from "@lifeline/parts";
import { Archive, ArchiveRestore, Check, Pencil, Repeat, Undo2 } from "lucide-react";
import type { Task } from "../domain/types";
import { describeRecurrence } from "../domain/occurrences";
import { completedOccurrencesOf } from "../domain/completed";
import { correctCompleted, editTask, moveItem, normalizeTask, setArchived, setCompleted, setEstimate, setTaskProject, useOverrides } from "../data/repo";
import { APP_ID } from "../schedulable";
import { DayPicker, ProjectPicker } from "./TaskFields";
import { TaskDialog } from "./TaskDialog";

/** Typed values are written a moment after the typing stops, as the Vault's editor writes. */
const WRITE_DELAY = 500;

/** How many completed Occurrences the Peek lists at first, and adds with each Show more. */
const PAGE = 10;

/**
 * The Tasks App's part of a Task's Peek (ADR 0085): the Task's own Fields
 * edited where it was peeked — its day, Project, Estimate, notes and Tags —
 * and its operations (done, archive, push), and the days it was completed,
 * each correctable (ADR 0142). The guarded ones change only through the App's
 * intents (`moveItem`, `setCompleted`, `correctCompleted`, `setTaskProject`);
 * its recurrence through the Task dialog. The title, the user's own Fields and
 * the ways through are the Peek's frame's.
 */
export function TaskPeek({ doc }: PeekProps) {
  // Keyed by the Task: following a link to another one must not carry an edit over.
  return <TaskPeekPart key={doc.id} doc={doc} />;
}

function TaskPeekPart({ doc }: { doc: Document }) {
  const task = normalizeTask(doc as Task);
  const [editing, setEditing] = useState(false);
  const pushFlow = usePushFlow();
  const suggestions = useTagVocabulary().map((v) => v.tag);
  // Its own ids: the Peek may sit over a page with the Task dialog's.
  const dayId = useId();
  const day = useCommitDraft(task.date ?? "", (d) => moveItem(task.id, d || null), { delay: WRITE_DELAY });
  const oneTime = !task.recurrence;
  const done = oneTime && !!task.completedOn;
  const archived = task.status === "archived";

  function push() {
    const item = { appId: APP_ID, itemId: task.id, date: task.date, estimateMin: task.estimate };
    pushFlow.push({ title: task.title, estimateMin: task.estimate, run: (min) => pushSurfaceItem(item, min) });
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        {oneTime && (
          <Button size="sm" variant={done ? "outline" : "default"} onClick={() => void setCompleted(task.id, done ? null : todayStr())}>
            {done ? <Undo2 /> : <Check />}
            {done ? "Not done" : "Done"}
          </Button>
        )}
        {oneTime && !done && !archived && (
          <Button size="sm" variant="outline" onClick={push} title="Find this Task time in the Schedule">
            Push
          </Button>
        )}
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            void setArchived(task, !archived);
            toast.success(archived ? "Task restored" : "Task archived");
          }}
        >
          {archived ? <ArchiveRestore /> : <Archive />}
          {archived ? "Restore" : "Archive"}
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setEditing(true)}>
          <Pencil /> Edit
        </Button>
      </div>
      {/* Done shows its day here, ready to change (ADR 0142): no toast, no Clear ("Not done" undoes it). */}
      {done && task.completedOn && <WorkDayField key={task.id} showLabel required label="Done" value={task.completedOn} onCorrect={(day) => correctCompleted(task.id, day)} />}

      {oneTime ? (
        <DayPicker id={dayId} value={day.draft} error={day.error} onChange={day.change} />
      ) : (
        <p className="flex min-w-0 items-center gap-2 text-sm">
          <Repeat className="text-muted-foreground size-4 shrink-0" />
          <span className="min-w-0">{task.recurrence && describeRecurrence(task.recurrence)}</span>
        </p>
      )}

      {!oneTime && <CompletedOccurrences task={task} />}

      <ProjectPicker
        current={task.project}
        project={task.project}
        milestone={task.milestone}
        onChange={(p, m) => void setTaskProject(task.id, p, m)}
      />

      <Field label="Estimate">
        <EstimatePicker value={task.estimate} onChange={(min) => void setEstimate(task.id, min)} />
      </Field>
      <CommitField label="Notes" multiline rows={3} delay={WRITE_DELAY} value={task.notes} placeholder="Optional" onCommit={(notes) => editTask(task.id, { notes })} />
      <Field label="For">
        <PeopleField label="For" value={task.for ?? []} onChange={(ids) => void editTask(task.id, { for: ids })} />
      </Field>
      <Field label="Tags">
        <TagInput
          value={task.tags ?? []}
          onChange={(tags) => void editTask(task.id, { tags })}
          suggestions={suggestions}
          normalize={normalizeTag}
          placeholder="Add tag…"
        />
      </Field>
      <TaskDialog open={editing} onOpenChange={setEditing} task={task} />
      {pushFlow.dialog}
    </div>
  );
}

/**
 * A recurring Task's completed Occurrences, the newest due first, PAGE at a
 * time: each its due day and the day it was done, which can be changed
 * (ADR 0142) while the day it was due stays. Nothing while none is done.
 */
function CompletedOccurrences({ task }: { task: Task }) {
  const entries = completedOccurrencesOf(task, useOverrides());
  const [shown, setShown] = useState(PAGE);
  if (entries.length === 0) return null;
  const left = entries.length - shown;
  return (
    <section aria-label="Completed" className="grid gap-2">
      <h3 className="text-muted-foreground text-sm font-medium">Completed</h3>
      <ul className="grid gap-1">
        {entries.slice(0, shown).map((e) => (
          <li key={e.key} className="flex min-w-0 items-center justify-between gap-2">
            <span className="text-muted-foreground min-w-0 text-sm">Due {formatHuman(e.sourceDate)}</span>
            <div className="shrink-0">
              <WorkDayField required label={`Done, due ${formatHuman(e.sourceDate)}`} value={e.completedOn} onCorrect={(day) => correctCompleted(e.key, day)} />
            </div>
          </li>
        ))}
      </ul>
      {left > 0 && (
        <Button size="xs" variant="ghost" className="text-muted-foreground justify-self-start" onClick={() => setShown((n) => n + PAGE)}>
          Show more ({left} left)
        </Button>
      )}
    </section>
  );
}

import { type CommandArg, type CommandDef, type CommandDialogProps, type DateStr } from "@lifeline/core";
import { COLOR_SLOTS } from "@lifeline/ui";
import { FolderKanban, ChartGantt, Pencil, Plus, Shuffle } from "lucide-react";
import { ProjectDialog } from "./components/ProjectDialog";
import { milestoneLaneCommands } from "./milestoneLaneCommands";
import { clearArg, readClear } from "./commandParts";
import { placeTaskCommand } from "./placeTaskCommand";
import { addProject, correctProjectDays, getProject, moveProject, updateProject, type OpenTasks } from "./data/repo";
import type { ProjectDayChanges } from "./domain/days";
import { PROJECT, PROJECTS_HOME, STAGES, stageLabel, type Stage } from "./domain/types";

function NewProjectCommandDialog(props: CommandDialogProps) {
  return <ProjectDialog open={props.open} onOpenChange={props.onOpenChange} />;
}

const stageOptions = STAGES.map((s) => ({ value: s.value, label: s.label }));

/** The fields a Project is made and edited by, as an agent supplies them. */
const projectFields: CommandArg[] = [
  { key: "outcome", label: "Outcome", kind: "text", hint: "One line: what finished looks like." },
  { key: "start", label: "Planned start", kind: "date", hint: "The day it is meant to start; not the day it did." },
  { key: "deadline", label: "Deadline", kind: "date" },
  { key: "emoji", label: "Emoji", kind: "text", hint: "The Project's face; one emoji." },
  { key: "color", label: "Colour", kind: "select", options: COLOR_SLOTS.map((c) => ({ value: c, label: c })) },
];

/** The fields a Project is made and edited by, as the Command read them; the cleared ones emptied. */
function readProjectFields(a: Record<string, unknown>, clear: Set<string> = new Set()) {
  const text = (k: string) => (clear.has(k) ? "" : (a[k] as string | undefined));
  const day = (k: string) => (clear.has(k) ? null : (a[k] as DateStr | undefined));
  return { outcome: text("outcome"), start: day("start"), deadline: day("deadline"), emoji: text("emoji"), color: text("color") };
}

function checkDates(start: DateStr | null | undefined, deadline: DateStr | null | undefined) {
  if (start && deadline && deadline < start) throw new Error("The deadline comes before the start");
}

async function projectOf(id: unknown) {
  const p = await getProject(id as string);
  if (!p) throw new Error("Project not found");
  return p;
}

// Making a Project is deliberate, not seconds: no capture Command (ADR 0060).
export const projectCommands: CommandDef[] = [
  {
    id: "projects.new",
    title: "New project…",
    keywords: ["project", "outcome", "plan", "goal"],
    icon: Plus,
    dialog: NewProjectCommandDialog,
    args: [
      { key: "title", label: "Title", kind: "text", required: true },
      { key: "stage", label: "Stage", kind: "select", options: stageOptions, hint: "Defaults to Planned." },
      ...projectFields,
    ],
    returnsDocument: true,
    async invoke(a) {
      const fields = readProjectFields(a);
      checkDates(fields.start, fields.deadline);
      const id = await addProject({ title: a.title as string, stage: a.stage as Stage | undefined, ...fields });
      return { id, message: `Added project “${a.title}” with To do, Doing and Done lanes` };
    },
  },
  {
    id: "projects.edit",
    title: "Edit project",
    keywords: ["project", "outcome", "deadline", "rename"],
    icon: Pencil,
    args: [
      { key: "project", label: "Project", kind: "link", linkType: PROJECT, required: true },
      { key: "title", label: "Title", kind: "text" },
      ...projectFields,
      { key: "started", label: "Started", kind: "date", hint: "Correct the day it actually started. Never a day to come, never after Ended. Changes no stage." },
      { key: "ended", label: "Ended", kind: "date", hint: "Correct the day a done or dropped Project ended. Never a day to come, never before Started. Changes no stage." },
      clearArg(["outcome", "start", "deadline", "emoji", "color"]),
    ],
    returnsDocument: true,
    async invoke(a) {
      const fields = readProjectFields(a, readClear(a));
      const p = await projectOf(a.project);
      checkDates(fields.start === undefined ? p.start : fields.start, fields.deadline === undefined ? p.deadline : fields.deadline);
      const title = (a.title as string | undefined) ?? p.title;
      // The days first: their refusal writes nothing, and the fields are then written over them.
      const days: ProjectDayChanges = {};
      if (a.started !== undefined) days.startedOn = a.started as DateStr;
      if (a.ended !== undefined) days.endedOn = a.ended as DateStr;
      if (Object.keys(days).length) await correctProjectDays(p.id, days);
      await updateProject(await projectOf(p.id), { title, ...fields });
      return { id: p.id, message: `Edited project “${title}”` };
    },
  },
  {
    id: "projects.stage",
    title: "Move project to stage",
    keywords: ["project", "stage", "finish", "drop", "pause", "activate"],
    icon: Shuffle,
    args: [
      { key: "project", label: "Project", kind: "link", linkType: PROJECT, required: true },
      { key: "stage", label: "Stage", kind: "select", options: stageOptions, required: true },
      {
        key: "openTasks",
        label: "Open tasks",
        kind: "select",
        options: [
          { value: "leave", label: "Leave them open" },
          { value: "archive", label: "Archive them" },
          { value: "loose", label: "Keep as loose tasks" },
        ],
        hint: "Required to finish (done) or drop a Project that still has open Tasks: leave them where they stand, archive them, or take them out of the Project as loose Tasks.",
      },
    ],
    returnsDocument: true,
    async invoke(a) {
      const p = await projectOf(a.project);
      const stage = a.stage as Stage;
      await moveProject(p.id, stage, a.openTasks as OpenTasks | undefined);
      return { id: p.id, message: `${p.title} → ${stageLabel(stage)}` };
    },
  },
  { id: "projects.open", title: "Go to Projects", keywords: ["projects", "board", "kanban"], icon: FolderKanban, run: ({ navigate }) => navigate(PROJECTS_HOME) },
  { id: "projects.timeline", title: "Go to project timeline", keywords: ["projects", "timeline", "gantt", "deadlines"], icon: ChartGantt, run: ({ navigate }) => navigate("/app/projects/timeline") },
  ...milestoneLaneCommands,
  placeTaskCommand,
];

import { WorkDayField } from "@lifeline/parts";
import { PROJECT_DAY_LABEL, projectDayApplies, type ProjectDay } from "../domain/days";
import type { Project } from "../domain/types";
import { correctProjectDays } from "../data/repo";

/**
 * The days a Project started and ended (ADR 0142), on its page and in its
 * Peek: those that apply to its stage, each changed through the App's
 * operation, a refusal under its field. Draws nothing when neither applies.
 */
export function ProjectDays({ project }: { project: Project }) {
  const days = { startedOn: project.startedOn || null, endedOn: project.endedOn || null };
  const shown = (["startedOn", "endedOn"] as ProjectDay[]).filter((field) => projectDayApplies({ stage: project.stage, ...days }, field));
  if (shown.length === 0) return null;
  const judgedAgainst = [project.id, days.startedOn, days.endedOn].join(" ");
  return (
    <div className="grid w-full max-w-sm grid-cols-2 items-start gap-2">
      {shown.map((field) => (
        // Keyed by the Project too: a refusal stays with the Project it was about.
        <WorkDayField
          key={`${project.id}-${field}`}
          showLabel
          required
          label={PROJECT_DAY_LABEL[field]}
          value={days[field] ?? ""}
          judgedAgainst={judgedAgainst}
          onCorrect={(day) => correctProjectDays(project.id, { [field]: day })}
        />
      ))}
    </div>
  );
}

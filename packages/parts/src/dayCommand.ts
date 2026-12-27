import { pickLinked, type CommandArg, type CommandDef, type DateStr } from "@lifeline/core";
import { WORK_DAY_LABEL, workDayApplies, type WorkAcquisition, type WorkDay, type WorkDayChanges, type WorkDaysShown } from "./days";
import type { Engagement } from "./shelf";

/**
 * The Command each shelved medium's App offers to set or clear a named work's
 * days (ADR 0142), for Claude and Macros: through the App's own operation and
 * the Parts kit's rule, so it refuses what the work's page refuses. It has no
 * dialog and no `run`, so the palette lists no entry of its own for it.
 */

/** What the Command reads of a work. */
export interface DatedWork extends WorkDaysShown {
  id: string;
  title: string;
  type: string;
}

export interface SetDaysCommandConfig<W extends DatedWork> {
  /** The App's id: the Command is `<app>.set-days`. */
  app: string;
  /** What the App's works are, for the work argument's hint ("book, comic or manga"). */
  noun: string;
  /** The days this medium's works can have corrected, in the order the Command lists them. */
  days: readonly WorkDay[];
  works: () => Promise<W[]>;
  /** The App's operation for several days (its repo's `correctDays`): runs `check` on the work as stored, then the kit's rule. */
  correctDays: (work: W, changes: WorkDayChanges, check: (work: W) => void) => Promise<void>;
  /** How the App names a Shelf for this work ("To read", "Watched"). */
  shelfLabel: (work: W, engagement: Engagement) => string;
  /** How the App names an Acquisition, for a medium that keeps copies. */
  acquisitionLabel?: Record<WorkAcquisition, string>;
}

/** The Shelves and Acquisitions on which each day applies (`workDayApplies`), for a refusal to name. */
const STARTED_SHELVES: Engagement[] = ["IN_PROGRESS", "DONE", "ABANDONED"];
const HELD: WorkAcquisition[] = ["OWNED", "BORROWED", "GONE"];

/** "A, B or C". */
const either = (names: string[]) => (names.length > 1 ? `${names.slice(0, -1).join(", ")} or ${names.at(-1)}` : names[0]!);

/** The refusal for a day that doesn't apply to the work: what it is now, and the Shelf (or Acquisition) the day needs. */
function needs<W extends DatedWork>(cfg: SetDaysCommandConfig<W>, work: W, field: WorkDay): string {
  if (field === "acquiredOn") {
    const label = cfg.acquisitionLabel;
    const now = work.acquisition && label ? label[work.acquisition] : "without a copy";
    return `“${work.title}” is ${now}: an Acquired day needs ${either(HELD.map((a) => label?.[a] ?? a))}.`;
  }
  const shelves = field === "startedOn" ? STARTED_SHELVES : (["DONE"] as Engagement[]);
  return `“${work.title}” is ${cfg.shelfLabel(work, work.engagement)}: a ${WORK_DAY_LABEL[field]} day needs ${either(shelves.map((e) => cfg.shelfLabel(work, e)))}.`;
}

export function setDaysCommand<W extends DatedWork>(cfg: SetDaysCommandConfig<W>): CommandDef {
  const dayArgs: CommandArg[] = cfg.days.map((d) => ({ key: d, label: `${WORK_DAY_LABEL[d]} on`, kind: "date", hint: "YYYY-MM-DD, today at the latest. Leave out to keep the day as it is." }));
  const named = either(cfg.days.map((d) => WORK_DAY_LABEL[d]));
  return {
    id: `${cfg.app}.set-days`,
    title: "Set a work's days",
    keywords: ["day", "date", "started", "finished", ...(cfg.days.includes("acquiredOn") ? ["acquired"] : []), "correct", "backdate", cfg.app],
    agentDescription: `Sets or clears a work's ${named} days, as its page does; never moves its Shelf. A day is set only where it applies: Started on a work in progress, done or dropped; Finished on a done one${cfg.days.includes("acquiredOn") ? "; Acquired on one owned, borrowed or gone" : ""}. No day after today; Finished never before Started (the same day is fine). Leave a day out to keep it; name it in clear to empty it. A refusal changes nothing.`,
    args: [
      { key: "work", label: "Work", kind: "text", required: true, hint: `Id or exact title of a ${cfg.noun} already on the shelf.` },
      ...dayArgs,
      { key: "clear", label: "Clear", kind: "multiselect", options: cfg.days.map((d) => ({ value: d, label: WORK_DAY_LABEL[d] })), hint: "Days to empty (I don't remember when). A day can't be both given and cleared." },
    ],
    returnsDocument: true,
    async invoke(a) {
      const works = await cfg.works();
      const id = pickLinked({ key: "work", label: "Work", kind: "link" }, String(a.work ?? ""), works);
      const work = works.find((w) => w.id === id)!;
      const clear = new Set((a.clear as WorkDay[] | undefined) ?? []);
      const changes: WorkDayChanges = {};
      for (const d of cfg.days) {
        const day = a[d] as DateStr | undefined;
        if (day !== undefined && clear.has(d)) throw new Error(`Clear: ${WORK_DAY_LABEL[d]} is both given and cleared; nothing was changed`);
        if (day !== undefined) changes[d] = day;
        else if (clear.has(d)) changes[d] = "";
      }
      if (Object.keys(changes).length === 0) throw new Error("Give a day to set or name one in clear; nothing was changed");
      const check = (stored: W) => {
        for (const d of cfg.days) if (changes[d] && !workDayApplies(stored, d)) throw new Error(needs(cfg, stored, d));
      };
      try {
        await cfg.correctDays(work, changes, check);
      } catch (e) {
        throw new Error(`${(e as Error).message} Nothing was changed.`);
      }
      const said = cfg.days.filter((d) => d in changes).map((d) => `${WORK_DAY_LABEL[d]} ${changes[d] || "cleared"}`);
      return { id, message: `${work.title}: ${said.join(" · ")}` };
    },
  };
}

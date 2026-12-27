import type { ReactNode } from "react";
import { useBacklinkRows, useOpenPeek } from "@lifeline/core";
import { cn, CommitField, Page, PageHeader } from "@lifeline/ui";
import { attemptOrReject } from "./announce";
import { ReviewEditor } from "./Marks";
import { PEEK_WRITE_DELAY } from "./WorkPeekFields";
import type { StageEntry } from "./Stage";
import { WorkPlayer } from "./WorkPlayer";
import { WorkDayField } from "./WorkDayField";

/**
 * One day in the Work page's History. A day the App only stamped (Added,
 * Slotted) is read-only and left out while empty. A day that can be corrected
 * (ADR 0142) carries `correct`, the App's operation: it shows as a
 * `WorkDayField`, "No date" while empty, so the App hands it in only where it
 * applies (`workDayApplies`).
 */
export interface HistoryDay {
  label: string;
  /** `YYYY-MM-DD`, "" = none. */
  value: string;
  /** The App's operation correcting the day ("" clears it); a refusal (throw) shows under the field. */
  correct?: (day: string) => unknown;
}

/** A section of the Work page: a sentence-case heading over its content, named for assistive tech by the heading (or `label`). */
export function Section({ title, label = title, children }: { title: string; label?: string; children: ReactNode }) {
  return (
    <section className="grid min-w-0 gap-2" aria-label={label}>
      <h2 className="text-muted-foreground text-sm font-medium">{title}</h2>
      {children}
    </section>
  );
}

/** The Documents that link to the work (Quotes, Notes…): each one peeked where the user is. */
function Backlinks({ workId }: { workId: string }) {
  const rows = useBacklinkRows(workId);
  const open = useOpenPeek();
  if (rows.length === 0) return null;
  return (
    <Section title={`Mentioned in · ${rows.length}`}>
      <ul className="grid gap-1">
        {rows.map((r) => (
          <li key={`${r.sourceId}/${r.field ?? ""}`} className="min-w-0">
            <button
              type="button"
              className="focus-visible:ring-ring hover:bg-accent w-full min-w-0 rounded-md px-2 py-1 text-left text-sm focus-visible:ring-2 focus-visible:outline-none"
              onClick={() => open(r.sourceId)}
            >
              {r.title}
            </button>
          </li>
        ))}
      </ul>
    </Section>
  );
}

/**
 * A family work's own page (the Work page, CONTEXT.md): its cover and byline,
 * where it stands and the App's transitions, every plain Field edited in place
 * (as its Peek edits them, ADR 0085), its Parts, the Review, its history and
 * the Documents that mention it. While the work is in progress its App hands
 * in its `player` (the stage entry Culture's stage takes, ADR 0140): the
 * medium's Player shows in place of the cover, the main button under it (in
 * the Phone dock on a phone). The frame is shared; the App hands in its own
 * pieces — its Fields (`WorkPeekFields` and its extras), its actions, its
 * Parts and anything of its own (the Library's series) as `children`.
 */
export function WorkPage({
  work,
  onPatch,
  back,
  cover,
  player,
  byline,
  status,
  actions,
  fields,
  parts,
  dates,
  review = true,
  children,
}: {
  work: { id: string; title: string; body?: string };
  /** The App's write, for the title and the Review; a refusal (throw) shows under the title, or as a toast for the Review. */
  onPatch: (patch: { title?: string; body?: string }) => unknown;
  /** The way back to the App. */
  back: ReactNode;
  cover: ReactNode;
  /** The work in progress as its Player draws it, shown in place of `cover`; null or left out for any other work. */
  player?: StageEntry | null;
  byline?: ReactNode;
  /** Where it stands: its Shelf, Acquisition, slot. */
  status?: ReactNode;
  /** The App's own transitions — the only way a guarded Field moves. */
  actions?: ReactNode;
  /** Its plain Fields, edited in place. */
  fields: ReactNode;
  /** Its Parts and Groups (`PartsSection`), for an App that keeps them. */
  parts?: ReactNode;
  /** Its history: the days the App stamped, read-only, and the ones it lets be corrected. */
  dates: HistoryDay[];
  /** The Review, for an App whose works carry one (false for the Arcade's games: no body). */
  review?: boolean;
  /** The App's own sections, after the Parts. */
  children?: ReactNode;
}) {
  const history = dates.filter((d) => d.value || d.correct);
  // What a refused day was judged against: the work and its days. A refusal goes once any of them moves.
  const judgedAgainst = [work.id, ...history.map((d) => d.value)].join(" ");
  return (
    <Page>
      <div className="min-w-0">{back}</div>
      <header className={cn("grid min-w-0 gap-4", player ? "cq-md:grid-cols-[auto_minmax(0,1fr)]" : "cq-md:grid-cols-[10rem_minmax(0,1fr)]")}>
        {player ? (
          // The Player at its own width; a narrow container stacks it above the title.
          <div className="min-w-0 self-start">
            <WorkPlayer work={player} />
          </div>
        ) : (
          // A cover's width: a phone shows it smaller, above the title.
          <div className="w-32 self-start cq-md:w-full">{cover}</div>
        )}
        <div className="grid min-w-0 content-start gap-2">
          <PageHeader title={work.title} />
          {byline && <div className="text-muted-foreground min-w-0 text-sm">{byline}</div>}
          {status && <div className="text-muted-foreground min-w-0 text-sm">{status}</div>}
          {actions && <div className="flex min-w-0 flex-wrap items-center gap-2">{actions}</div>}
        </div>
      </header>

      <Section title="Details">
        <CommitField
          label="Title"
          delay={PEEK_WRITE_DELAY}
          value={work.title}
          onCommit={(title) => {
            if (!title.trim()) throw new Error("A work needs a title.");
            return onPatch({ title: title.trim() });
          }}
        />
        {fields}
      </Section>

      {parts}
      {children}

      {review && <ReviewEditor body={work.body ?? ""} onSave={(body) => attemptOrReject(async () => onPatch({ body }))} />}

      {history.length > 0 && (
        <Section title="History">
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 cq-md:grid-cols-3">
            {history.map((d) => (
              // Keyed by the work too: a refusal stays with the work it was about.
              <div key={`${work.id}-${d.label}`} className="grid min-w-0 gap-0.5">
                <dt className="text-muted-foreground text-xs">{d.label}</dt>
                <dd className="min-w-0 text-sm tabular-nums">{d.correct ? <WorkDayField label={d.label} value={d.value} judgedAgainst={judgedAgainst} onCorrect={d.correct} /> : d.value}</dd>
              </div>
            ))}
          </dl>
        </Section>
      )}

      <Backlinks workId={work.id} />
    </Page>
  );
}

import { Checkbox, Field, Input, Label, TallyEditor } from "@lifeline/ui";
import { useLoggableTargets, type Tally } from "@lifeline/core";
import { DEFAULT_NEW_CAP, TOPIC_OCCURRENCES, type Topic } from "../domain/types";
import type { TopicInput } from "../data/repo";

/** A Topic's settings while they are edited: the cap as typed. */
export interface TopicDraft {
  name: string;
  cap: string;
  tallies: Tally[];
  enyeOwn: boolean;
}

export function topicDraft(topic?: Topic): TopicDraft {
  return { name: topic?.name ?? "", cap: String(topic?.newCap ?? DEFAULT_NEW_CAP), tallies: (topic?.tallies as Tally[] | undefined) ?? [], enyeOwn: !!topic?.enyeOwn };
}

/** What is wrong with the daily new cap as typed, shown under it; undefined when it is fine. */
export function capError(cap: string): string | undefined {
  return /^\s*\d+\s*$/.test(cap) ? undefined : "A whole number, 0 or more";
}

/** The draft as a Topic's input, or why it is not one yet. */
export function topicInputOf(d: TopicDraft): TopicInput | { error: string } {
  const error = capError(d.cap);
  if (error) return { error };
  return { name: d.name, newCap: Number(d.cap), tallies: d.tallies, enyeOwn: d.enyeOwn };
}

const sameTally = (a: Tally, b: Tally) => a.target === b.target && a.value === b.value && (a.occurrence ?? "") === (b.occurrence ?? "");

/** Whether two drafts hold the same settings: Save has nothing to save. */
export function sameDraft(a: TopicDraft, b: TopicDraft): boolean {
  return a.name === b.name && a.cap === b.cap && a.enyeOwn === b.enyeOwn && a.tallies.length === b.tallies.length && a.tallies.every((t, i) => sameTally(t, b.tallies[i]!));
}

/** A draft being edited and the saved settings it started from. */
export interface DraftState {
  draft: TopicDraft;
  base: TopicDraft;
}

/**
 * The draft once the saved settings read `saved`: a draft with no edits of its
 * own follows a change saved elsewhere; one with edits keeps them. The same
 * state back when nothing saved changed.
 */
export function followSaved(state: DraftState, saved: TopicDraft): DraftState {
  if (sameDraft(state.base, saved)) return state;
  return { draft: sameDraft(state.draft, state.base) ? saved : state.draft, base: saved };
}

/**
 * A Topic's Fields (CONTEXT.md "Topic"): its name, the daily new cap, ñ as its
 * own letter, and the Tallies a day practised fires (ADR 0059). One set,
 * shared by **New topic** and a Topic page's Settings section (ADR 0124).
 */
export function TopicFields({ draft, onChange, onSubmit, autoFocus }: { draft: TopicDraft; onChange: (patch: Partial<TopicDraft>) => void; onSubmit: () => void; autoFocus?: boolean }) {
  const targets = useLoggableTargets();
  return (
    <div className="grid gap-4">
      <div className="grid grid-cols-[1fr_8rem] gap-3">
        <Field label="Name" className="min-w-0">
          <Input value={draft.name} onChange={(e) => onChange({ name: e.target.value })} placeholder="Spanish, History…" autoFocus={autoFocus} onKeyDown={(e) => e.key === "Enter" && onSubmit()} />
        </Field>
        <Field label="New per day" error={capError(draft.cap)}>
          <Input value={draft.cap} onChange={(e) => onChange({ cap: e.target.value })} inputMode="numeric" onKeyDown={(e) => e.key === "Enter" && onSubmit()} />
        </Field>
      </div>
      <p className="text-muted-foreground -mt-2 text-xs">At most this many new prompts enter practice each day, always after what is due.</p>
      <div className="flex items-start gap-2">
        <Checkbox id="lg-enye" checked={draft.enyeOwn} onCheckedChange={(v) => onChange({ enyeOwn: v === true })} className="mt-0.5" />
        <div className="grid min-w-0 gap-0.5">
          <Label htmlFor="lg-enye">ñ is its own letter</Label>
          <p className="text-muted-foreground text-xs">In puzzles, off lets n stand for ñ (niño is nino); on keeps them apart and adds ñ to the keyboard.</p>
        </div>
      </div>
      <div className="grid gap-2">
        <Label>Tallies</Label>
        <TallyEditor tallies={draft.tallies} onChange={(tallies) => onChange({ tallies })} targets={targets} occurrences={TOPIC_OCCURRENCES} />
      </div>
    </div>
  );
}

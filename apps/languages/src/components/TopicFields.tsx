import { Checkbox, Input, Label, TallyEditor } from "@lifeline/ui";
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

/** The draft as a Topic's input, or why it is not one yet. */
export function topicInputOf(d: TopicDraft): TopicInput | { error: string } {
  const newCap = Number(d.cap);
  if (!Number.isFinite(newCap) || newCap < 0) return { error: "The daily new cap must be 0 or more" };
  return { name: d.name, newCap, tallies: d.tallies, enyeOwn: d.enyeOwn };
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
        <div className="grid min-w-0 gap-2">
          <Label htmlFor="lg-name">Name</Label>
          <Input id="lg-name" value={draft.name} onChange={(e) => onChange({ name: e.target.value })} placeholder="Spanish, History…" autoFocus={autoFocus} onKeyDown={(e) => e.key === "Enter" && onSubmit()} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="lg-cap">New per day</Label>
          <Input id="lg-cap" value={draft.cap} onChange={(e) => onChange({ cap: e.target.value })} inputMode="numeric" onKeyDown={(e) => e.key === "Enter" && onSubmit()} />
        </div>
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

import { useMemo } from "react";
import type { NewCap } from "../domain/practice";
import { useAllMaterial, useRecalls, useTopics } from "../data/repo";
import { PracticeRun } from "./PracticeRun";

/** Everything: every live Topic's material, each Topic held to its own new cap. */
export function useEverything() {
  const topics = useTopics();
  const allMaterial = useAllMaterial();
  const liveTopics = useMemo(() => topics.filter((t) => !t.archived), [topics]);
  const capOf: NewCap = useMemo(() => {
    const caps = new Map(liveTopics.map((t) => [t.id, t.newCap]));
    return (t: string) => caps.get(t) ?? 0;
  }, [liveTopics]);
  const everything = useMemo(() => {
    const ids = new Set(liveTopics.map((t) => t.id));
    return allMaterial.filter((m) => ids.has(m.topicId));
  }, [allMaterial, liveTopics]);
  return { liveTopics, capOf, everything };
}

/** A practice of everything at once (the Due Card's, "Practise everything"), each Topic's cap still holding. */
export function EverythingPractice({ onDone }: { onDone: () => void }) {
  const { capOf, everything } = useEverything();
  const recalls = useRecalls();
  return <PracticeRun label="Everything" items={everything} recalls={recalls} newCap={capOf} onDone={onDone} />;
}

import { useState } from "react";
import { useNavigate } from "react-router";
import { Button, PhoneDock, toast, toastWithUndo } from "@lifeline/ui";
import { Archive, ArchiveRestore, Trash2 } from "lucide-react";
import { deleteTopic, restoreTopic, setTopicArchived, updateTopic } from "../data/repo";
import type { Topic } from "../domain/types";
import { TopicFields, followSaved, sameDraft, topicDraft, topicInputOf, type DraftState } from "../components/TopicFields";
import { topicHref, topicsHref } from "../places";

/** What the foot of Settings offers: a Topic that holds anything is archived (or brought back), never deleted. */
type Ending = "archive" | "unarchive" | "delete";

const ENDING: Record<Ending, { heading: string; hint: string; action: string; Icon: typeof Archive }> = {
  archive: { heading: "Archive", hint: "Out of the Topics and out of practice, everything kept. A topic that holds anything is archived, never deleted.", action: "Archive", Icon: Archive },
  unarchive: { heading: "Bring it back", hint: "Back in the Topics and in practice.", action: "Unarchive", Icon: ArchiveRestore },
  delete: { heading: "Delete", hint: "This topic holds nothing yet, so it can be deleted.", action: "Delete topic", Icon: Trash2 },
};

const endingOf = (topic: Topic, holds: number): Ending => (holds === 0 ? "delete" : topic.archived ? "unarchive" : "archive");

/**
 * A Topic page's Settings section (CONTEXT.md "Topic"): its Fields, **Save**,
 * and **Archive** — or, for a Topic that holds nothing, **Delete topic**.
 * Keyed by the Topic on its page, so it starts from what is saved, and follows
 * what is saved after (a Save, or a change synced from elsewhere) while it
 * holds no edits of its own.
 */
export function SettingsSection({ topic, holds }: { topic: Topic; holds: number }) {
  const navigate = useNavigate();
  const saved = topicDraft(topic);
  const [state, setState] = useState<DraftState>({ draft: saved, base: saved });
  const followed = followSaved(state, saved);
  if (followed !== state) setState(followed);
  const { draft } = followed;
  const input = topicInputOf(draft);
  const ending = endingOf(topic, holds);
  const { heading, hint, action, Icon } = ENDING[ending];

  async function save() {
    if ("error" in input) return;
    let row: Topic;
    try {
      row = await updateTopic(topic, input);
    } catch (err) {
      return void toast.error(`Could not save the topic: ${(err as Error).message}`);
    }
    // What was saved, trimmed and all, is the draft now.
    const now = topicDraft(row);
    setState({ draft: now, base: now });
    toast.success("Topic updated");
  }

  async function archive() {
    await setTopicArchived(topic.id, !topic.archived);
    toast.success(topic.archived ? `${topic.name} is back` : `${topic.name} archived — everything kept`);
  }

  async function remove() {
    try {
      await deleteTopic(topic.id);
    } catch (err) {
      return void toast.error(`Could not delete the topic: ${(err as Error).message}`);
    }
    navigate(topicsHref());
    toastWithUndo(`${topic.name} deleted`, async () => {
      await restoreTopic(topic);
      navigate(topicHref(topic.id, "settings"));
    });
  }

  return (
    <div className="grid gap-6">
      <TopicFields draft={draft} onChange={(patch) => setState((s) => ({ ...s, draft: { ...s.draft, ...patch } }))} onSubmit={() => void save()} />
      <PhoneDock>
        <Button className="justify-self-end" onClick={() => void save()} disabled={sameDraft(draft, saved) || "error" in input}>
          Save
        </Button>
      </PhoneDock>

      <section className="grid gap-2 border-t pt-4">
        <h2 className="text-muted-foreground text-sm font-medium">{heading}</h2>
        <p className="text-muted-foreground text-xs">{hint}</p>
        <Button variant={ending === "delete" ? "destructive" : "outline"} className="justify-self-start" onClick={() => void (ending === "delete" ? remove() : archive())}>
          <Icon /> {action}
        </Button>
      </section>
    </div>
  );
}

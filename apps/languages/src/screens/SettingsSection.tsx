import { useState } from "react";
import { useNavigate } from "react-router";
import { Button, PhoneDock, toast, toastWithUndo } from "@lifeline/ui";
import { Archive, ArchiveRestore, Trash2 } from "lucide-react";
import { deleteTopic, restoreTopic, setTopicArchived, updateTopic } from "../data/repo";
import type { Topic } from "../domain/types";
import { TopicFields, topicDraft, topicInputOf, type TopicDraft } from "../components/TopicFields";
import { topicHref, topicsHref } from "../places";

/**
 * A Topic page's Settings section (CONTEXT.md "Topic"): its Fields, **Save**,
 * and **Archive** — or, for a Topic that holds nothing, **Delete topic**.
 * Keyed by the Topic on its page, so it starts from what is saved.
 */
export function SettingsSection({ topic, holds }: { topic: Topic; holds: number }) {
  const navigate = useNavigate();
  const [draft, setDraft] = useState<TopicDraft>(() => topicDraft(topic));
  const saved = topicDraft(topic);
  const changed = JSON.stringify(draft) !== JSON.stringify(saved);

  async function save() {
    const input = topicInputOf(draft);
    if ("error" in input) return void toast.error(input.error);
    try {
      await updateTopic(topic, input);
    } catch (err) {
      return void toast.error(`Could not save the topic: ${(err as Error).message}`);
    }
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
      <TopicFields draft={draft} onChange={(patch) => setDraft((d) => ({ ...d, ...patch }))} onSubmit={() => void save()} />
      <PhoneDock>
        <Button className="justify-self-end" onClick={() => void save()} disabled={!changed}>
          Save
        </Button>
      </PhoneDock>

      <section className="grid gap-2 border-t pt-4">
        <h2 className="text-muted-foreground text-sm font-medium">{holds > 0 ? (topic.archived ? "Bring it back" : "Archive") : "Delete"}</h2>
        <p className="text-muted-foreground text-xs">
          {holds > 0
            ? topic.archived
              ? "Back in the Topics and in practice."
              : "Out of the Topics and out of practice, everything kept. A topic that holds anything is archived, never deleted."
            : "This topic holds nothing yet, so it can be deleted."}
        </p>
        {holds > 0 ? (
          <Button variant="outline" className="justify-self-start" onClick={() => void archive()}>
            {topic.archived ? <ArchiveRestore /> : <Archive />} {topic.archived ? "Unarchive" : "Archive"}
          </Button>
        ) : (
          <Button variant="destructive" className="justify-self-start" onClick={() => void remove()}>
            <Trash2 /> Delete topic
          </Button>
        )}
      </section>
    </div>
  );
}

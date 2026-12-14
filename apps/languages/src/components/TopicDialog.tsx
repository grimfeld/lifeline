import { useEffect, useState } from "react";
import { Button, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, toast } from "@lifeline/ui";
import { addTopic, setActiveTopic } from "../data/repo";
import { TopicFields, topicDraft, topicInputOf } from "./TopicFields";

/**
 * **New topic** (CONTEXT.md "Topic"): its Fields, then **Create**. A Topic's
 * settings are edited on its page, in the Settings section.
 */
export function TopicDialog({ open, onOpenChange, onCreated }: { open: boolean; onOpenChange: (open: boolean) => void; onCreated?: (id: string) => void }) {
  const [draft, setDraft] = useState(topicDraft);

  useEffect(() => {
    if (open) setDraft(topicDraft());
  }, [open]);

  async function save() {
    const input = topicInputOf(draft);
    // A bad cap shows under its field.
    if ("error" in input) return;
    let created: string;
    try {
      created = await addTopic(input);
    } catch (err) {
      return void toast.error((err as Error).message);
    }
    setActiveTopic(created);
    toast.success(`${draft.name.trim()} added`);
    onOpenChange(false);
    onCreated?.(created);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>New topic</DialogTitle>
          <DialogDescription className="sr-only">Name a Topic, then keep words, sentences and facts in it.</DialogDescription>
        </DialogHeader>
        <TopicFields draft={draft} onChange={(patch) => setDraft((d) => ({ ...d, ...patch }))} onSubmit={() => void save()} autoFocus />
        <DialogFooter>
          <Button onClick={() => void save()}>Create</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

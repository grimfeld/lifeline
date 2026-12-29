import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { Button, PhoneDock, toast, useNarrow } from "@lifeline/ui";
import { documentType, patchDocument, useDocument, useDocuments, useLinkIndex, type Document } from "@lifeline/core";
import { DocumentEditor, MarginButton, useMargin } from "@lifeline/editor";
import { ArrowLeft, Trash2 } from "lucide-react";
import { MemoryForm } from "../components/MemoryForm";
import { MemoryAside, MemoryFoot, MemorySheetButton } from "../components/MemoryMargin";
import { deleteMemory, patchMemory, restoreMemory } from "../data/repo";
import { sameTitle } from "../domain/title";
import { MEMORY, type Memory } from "../domain/types";

/** Where a Memory leads back to: the Memories grid. */
const BACK = "/app/journal/memories";

/** "1 of 2 with this title", oldest first, on a Memory another one shares its title with; else nothing. */
function SameTitleLine({ id, memories }: { id: string; memories: readonly Memory[] }) {
  const same = sameTitle(memories, id);
  if (!same) return null;
  return (
    <p className="text-muted-foreground text-xs">
      {same.position} of {same.count} with this title
    </p>
  );
}

/** The Memory's Fields, saved as they change; its title when the box is left. */
function Fields({ memory }: { memory: Memory }) {
  const [title, setTitle] = useState(memory.title);
  const [error, setError] = useState("");
  useEffect(() => setTitle(memory.title), [memory.title]);
  async function save(patch: Parameters<typeof patchMemory>[1]) {
    try {
      await patchMemory(memory.id, patch);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }
  return (
    <MemoryForm
      value={{ title, date: memory.date, about: memory.about ?? [] }}
      titleError={error}
      onChange={(patch) => {
        if (patch.title !== undefined) setTitle(patch.title);
        else void save(patch);
      }}
      onTitleBlur={() => (title.trim() === memory.title ? setError("") : void save({ title }))}
    />
  );
}

/**
 * One Memory, on its own page under the Journal (ADR 0136): its title, date
 * and About in the Memory form the add dialog shares, its body (words and
 * photos) in the writing interface beneath, and, as on a Day, its margin
 * (what links to it and its Day: a column at the desk, shown or hidden with
 * its button or `Ctrl+\`, the one Sheet below it) and its foot (its Day and
 * the Memory before and after). On a phone its header (back, Delete) stays
 * at the top, as a single thing's page's does (ADR 0064), and the margin's
 * button sits in the Phone dock.
 */
export function MemoryScreen() {
  const { id } = useParams();
  const navigate = useNavigate();
  const memory = useDocument<Memory>(id);
  const memories = useDocuments<Memory>(MEMORY);
  const index = useLinkIndex();
  const margin = useMargin();
  const narrow = useNarrow();
  // Only the body and its Tags are written from the editor, so a Field changed beside it is never sent back as it was.
  const saveBody = useCallback((next: Document) => patchDocument(next.id, { body: next.body, tags: next.tags }), []);
  if (!memory || memory.type !== MEMORY) {
    return (
      <div className="text-muted-foreground grid justify-items-start gap-3 p-6 text-sm">
        <p>This memory isn't here — it may have been deleted, or it lives in another Workspace.</p>
        <Button asChild size={narrow ? "touch" : "sm"} variant="outline">
          <Link to={BACK}>
            <ArrowLeft /> Back to Memories
          </Link>
        </Button>
      </div>
    );
  }
  // Deleted at once, with Undo (CODING_STANDARDS § Deleting): the same Memory comes back.
  async function remove() {
    const title = memory!.title;
    const gone = await deleteMemory(memory!.id).catch((e: unknown) => {
      toast.error(`Couldn’t delete “${title}” — ${e instanceof Error ? e.message : String(e)}`);
      return null;
    });
    if (gone === null) return;
    toast.success(`“${title}” deleted`, gone ? { action: { label: "Undo", onClick: () => void restoreMemory(gone) } } : undefined);
    navigate(BACK);
  }
  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* A single thing's header stays at the top on a phone too (ADR 0064): only the margin's Sheet button moves to the Phone dock. */}
      <header className="flex min-w-0 items-center gap-2 border-b px-3 py-1.5">
        <Button asChild size={narrow ? "touch" : "sm"} variant="ghost">
          <Link to={BACK}>
            <ArrowLeft /> Memories
          </Link>
        </Button>
        <div className="ml-auto flex items-center gap-2">
          <Button size={narrow ? "touch" : "sm"} variant="ghost" onClick={() => void remove()}>
            <Trash2 /> Delete
          </Button>
          <PhoneDock>
            <MemorySheetButton memory={memory} index={index} />
          </PhoneDock>
          <MarginButton margin={margin} docId={memory.id} index={index} />
        </div>
      </header>
      <div className="flex min-h-0 flex-1">
        <div className="group/memory flex min-w-0 flex-1 flex-col">
          {/* Keyed by the Memory: stepping to another from the foot opens it at its top. */}
          <div key={memory.id} className="bg-page-surround min-h-0 flex-1 overflow-y-auto">
            <div className="page-sheet mx-auto grid min-h-full w-full max-w-3xl min-w-0 content-start gap-4 p-3">
              <SameTitleLine id={memory.id} memories={memories} />
              <Fields memory={memory} />
              <div className="min-h-40 min-w-0 rounded-lg border p-2">
                <DocumentEditor doc={memory} def={documentType(MEMORY)} index={index} bodyOnly bodyLabel="Words" save={saveBody} />
              </div>
            </div>
          </div>
          {/* While you write on a phone the editor's key bar lies over the foot, so it gives its room to the caret, as a Day's does. */}
          {/* ui-allow: viewport-breakpoint — follows the key bar, which only a phone has. */}
          <MemoryFoot memory={memory} memories={memories} className="max-md:group-has-[.cm-focused]/memory:hidden" />
        </div>
        {/* Drawn at the desk only, as a Day's margin: below it the margin is a Sheet. */}
        {margin.shown && margin.desk && <MemoryAside memory={memory} index={index} margin={margin} />}
      </div>
    </div>
  );
}

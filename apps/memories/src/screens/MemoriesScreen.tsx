import { useMemo, useState } from "react";
import { Link } from "react-router";
import { formatHuman, useDocuments } from "@lifeline/core";
import { Button, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, EmptyState, Page, PageHeader, PhoneDock, useNarrow } from "@lifeline/ui";
import { History, Images, Plus } from "lucide-react";
import { MemoryPhoto } from "../components/MemoryPhoto";
import { NewMemoryDialog } from "../components/NewMemoryDialog";
import { Remembered, useRemember } from "../components/Remembered";
import { newestFirst } from "../domain/order";
import { MEMORY, memoryHref, type Memory } from "../domain/types";

/** A tile with no photo: the title alone, in the photo's place. */
function TitleOnly({ title }: { title: string }) {
  return (
    <div className="bg-muted text-muted-foreground flex size-full items-center justify-center p-3 text-center text-sm">
      <span className="line-clamp-4 min-w-0 break-words">{title}</span>
    </div>
  );
}

/** One Memory in the grid: its first photo (or its title), its title and its date; opens the Memory. */
function MemoryTile({ memory }: { memory: Memory }) {
  return (
    <Link to={memoryHref(memory.id)} className="group focus-visible:ring-ring flex min-w-0 flex-col gap-1.5 rounded-lg focus-visible:ring-2 focus-visible:outline-none" aria-label={`${memory.title}, ${formatHuman(memory.date)}`}>
      <div className="bg-muted aspect-square w-full overflow-hidden rounded-lg border">
        <MemoryPhoto body={memory.body} className="size-full" onMissing={() => <TitleOnly title={memory.title} />} />
      </div>
      <div className="min-w-0 px-0.5">
        <div className="line-clamp-2 text-sm font-medium break-words">{memory.title}</div>
        <div className="text-muted-foreground text-xs">{formatHuman(memory.date)}</div>
      </div>
    </Link>
  );
}

/**
 * The Memories place of the Journal (ADR 0136): every Memory as a tile, the
 * newest date first — two columns on a phone. Remember brings back today's
 * Memory in a dialog, when there is an earlier one.
 */
export function MemoriesScreen() {
  const memories = useDocuments<Memory>(MEMORY);
  const [adding, setAdding] = useState(false);
  const [remembering, setRemembering] = useState(false);
  const shown = useMemo(() => newestFirst(memories), [memories]);
  const { today, recalled, next } = useRemember(memories);
  const narrow = useNarrow();
  // On a phone these sit in the dock above the Phone bar, not in the title row.
  const add = (className?: string, size?: "touch") => (
    <Button size={size} className={className} onClick={() => setAdding(true)}>
      <Plus /> New memory
    </Button>
  );
  const recall = (className: string, size?: "touch") =>
    recalled && (
      <Button variant="outline" size={size} className={className} onClick={() => setRemembering(true)}>
        <History /> Remember
      </Button>
    );
  return (
    <Page width="wide">
      <PageHeader title="Memories">
        {shown.length > 0 ? (
          <>
            {/* ui-allow: viewport-breakpoint — both move to the PhoneDock on a phone; which copy shows follows the device, as the dock does. */}
            {recall("max-md:hidden")}
            {/* ui-allow: viewport-breakpoint — as above. */}
            {add("max-md:hidden")}
          </>
        ) : null}
      </PageHeader>
      {shown.length === 0 ? (
        <EmptyState action={add()}>
          <Images className="mx-auto mb-2 size-5" /> The moments worth keeping: a photo, a few words, what it was about. Keep the first one.
        </EmptyState>
      ) : (
        <ul className="grid grid-cols-2 gap-3 cq-md:grid-cols-3 cq-lg:grid-cols-4 cq-xl:grid-cols-5">
          {shown.map((m) => (
            <li key={m.id} className="min-w-0">
              <MemoryTile memory={m} />
            </li>
          ))}
        </ul>
      )}
      {shown.length > 0 && (
        <PhoneDock>
          {/* ui-allow: viewport-breakpoint — the dock's copies, hidden at the desk where the title row has them. */}
          {recall("md:hidden", "touch")}
          {/* ui-allow: viewport-breakpoint — as above. */}
          {add("md:hidden", "touch")}
        </PhoneDock>
      )}
      <Dialog open={remembering && !!recalled} onOpenChange={setRemembering}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Remember</DialogTitle>
            <DialogDescription className="sr-only">A Memory from a past day.</DialogDescription>
          </DialogHeader>
          {recalled && <Remembered recalled={recalled} today={today} onAnother={next} touch={narrow} />}
        </DialogContent>
      </Dialog>
      <NewMemoryDialog open={adding} onOpenChange={setAdding} />
    </Page>
  );
}

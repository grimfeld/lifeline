import { useMemo } from "react";
import type { DateStr } from "@lifeline/core";
import { Badge, Button, cn, useNarrow } from "@lifeline/ui";
import { DrawnBook, MainActButton, partsByWork, tileStatus, TileMoreButton, type Group, type Part } from "@lifeline/parts";
import { AlertTriangle, MoreHorizontal, ShoppingCart } from "lucide-react";
import { workType, type WorkTypeId } from "../domain/workTypes";
import type { Author, Work } from "../domain/types";
import { acquire, isBuySignal, isStale, plank, slotAge, start } from "../domain/rules";
import { useAuthorIndex } from "../data/repo";
import { libraryParts } from "../parts";
import { stageEntryOf } from "../stage";
import { AuthorNames } from "./AuthorNames";
import { actOn, WorkActionsMenu } from "./WorkActions";

/** What every plank shares: the Library's one read of Parts, gathered by work once (never one read per work), and its Authors. */
interface PlankReads {
  partsOf: Map<string, { parts: Part[]; groups: Group[] }>;
  authors: Map<string, Author>;
}

/**
 * The Nightstand on the Library's page (#807, ADR 0141): one plank per medium in
 * `media`, each its works in slot order drawn as books (`DrawnBook`, #806) and an
 * empty dashed place per free slot. The page decides which media show (`plankMedia`).
 */
export function Nightstand({ items, media, today, onOpen }: { items: Work[]; media: WorkTypeId[]; today: DateStr; onOpen: (m: Work) => void }) {
  const authors = useAuthorIndex();
  // The same shared read the Gallery's status lines take (`useNextParts`): one for the page.
  const { parts, groups } = libraryParts.useAllParts();
  const partsOf = useMemo(() => partsByWork(parts, groups), [parts, groups]);
  if (media.length === 0) return null;
  return (
    <section aria-labelledby="nightstand-heading" className="grid gap-2">
      <h2 id="nightstand-heading" className="text-muted-foreground text-sm font-medium">
        Nightstand
      </h2>
      <div className="flex flex-wrap gap-x-6 gap-y-4">
        {media.map((t) => (
          <PlankOf key={t} items={items} type={t} today={today} onOpen={onOpen} reads={{ partsOf, authors }} />
        ))}
      </div>
    </section>
  );
}

/** One medium's plank: its name and count ("Books 4 of 5"), then its row of books on the wood, scrolling sideways by itself. */
function PlankOf({ items, type, today, onOpen, reads }: { items: Work[]; type: WorkTypeId; today: DateStr; onOpen: (m: Work) => void; reads: PlankReads }) {
  const def = workType(type);
  const { works, free, slotCount } = plank(items, type);
  return (
    <section data-plank={type} aria-label={`${def.plural} on the Nightstand`} className="grid max-w-full min-w-0 gap-1">
      <h3 className="text-muted-foreground px-1.5 text-sm">
        <span className="text-foreground font-medium">{def.plural}</span>{" "}
        <span className="tabular-nums">
          {works.length} of {slotCount}
        </span>
      </h3>
      <div data-scroll-x className="overflow-x-auto">
        {/* px-1.5: room for the wood's overhang at both ends; pt-1: for a book's focus ring, which the scroller would clip. */}
        <ul className="flex w-max min-w-full items-start gap-3 px-1.5 pt-1 pb-1">
          {works.map((w) => (
            <PlankWork key={w.id} item={w} all={items} today={today} onOpen={onOpen} reads={reads} />
          ))}
          {free.map((s) => (
            <li key={`free-${s}`} data-free-slot={s} className="flex w-28 shrink-0 flex-col">
              {/* The same box as a drawn book, so an empty place stands as tall as its neighbours. */}
              <span className="flex aspect-4/5 w-full items-end justify-center">
                {/* h-[94%]: a book's share of that box (`DrawnBook`'s height for a book). */}
                <span className="border-muted-foreground text-muted-foreground flex aspect-2/3 h-[94%] flex-col items-center justify-center rounded-sm border border-dashed text-xs">
                  <span className="tabular-nums">#{s}</span>
                  <span>free</span>
                </span>
              </span>
              <PlankBoard />
            </li>
          ))}
          {/* The wood runs on to the end of the row. */}
          <li aria-hidden="true" className="flex flex-1 flex-col">
            {/* h-35: a drawn book's box (w-28 at 4:5), so the wood lines up under the books. */}
            <span className="h-35" />
            <PlankBoard />
          </li>
        </ul>
      </div>
    </section>
  );
}

/** The piece of wood under one place, reaching half the gap each side so a row's pieces join into one plank. */
function PlankBoard() {
  return <span aria-hidden="true" className="bg-plank-nightstand border-plank-edge -mx-1.5 h-2.5 border-t-2" />;
}

/**
 * A work on a plank: its book (the button that opens its Work page, named
 * "Open <title>" as in the Gallery), then its title, its Authors (links), its slot
 * number and days in the slot (a warning from 60), "buy this" while it is still
 * wanted, ⋯ with today's items, and its main button (`PlankAct`). ⋯ stays
 * beside the title at every width: under a 112px book a 44px main button and ⋯
 * never fit side by side.
 */
function PlankWork({ item, all, today, onOpen, reads }: { item: Work; all: Work[]; today: DateStr; onOpen: (m: Work) => void; reads: PlankReads }) {
  const age = slotAge(item, today);
  const stale = isStale(item, today);
  return (
    <li data-plank-work={item.title} className="flex w-28 shrink-0 flex-col">
      <button type="button" aria-label={`Open ${item.title}`} onClick={() => onOpen(item)} className="focus-visible:ring-ring rounded-sm focus-visible:ring-2 focus-visible:outline-none">
        <DrawnBook title={item.title} coverUrl={item.coverUrl} type={item.type} size={item.size} />
      </button>
      <PlankBoard />
      <div className="mt-1 flex min-w-0 items-start">
        <p className="line-clamp-2 min-w-0 flex-1 pt-1 text-sm font-medium">{item.title}</p>
        <WorkActionsMenu
          item={item}
          all={all}
          trigger={
            <TileMoreButton className="-mr-2">
              <MoreHorizontal className="size-4" />
            </TileMoreButton>
          }
        />
      </div>
      <AuthorNames item={item} stacked className="text-muted-foreground cq-md:line-clamp-2 text-xs" />
      <p className="text-muted-foreground mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs tabular-nums">
        <span>#{item.slot}</span>
        {age !== null && (
          <span data-stale={stale || undefined} className={cn("flex items-center gap-0.5", stale && "text-warning")}>
            {stale && <AlertTriangle className="size-3" />}
            {age}d<span className="sr-only">{stale ? " in the slot, held too long" : " in the slot"}</span>
          </span>
        )}
      </p>
      {isBuySignal(item) && (
        <Badge className="mt-1 gap-1">
          <ShoppingCart className="size-3" /> buy this
        </Badge>
      )}
      <div className="mt-2">
        <PlankAct item={item} all={all} today={today} reads={reads} />
      </div>
    </li>
  );
}

/**
 * The one main button under a work on a plank (#808, spec #800). In progress,
 * the stage's own act (`MainActButton`, its short label): the next Part as "+1"
 * reads it ("Chapter 12"), else Finish, with no finish sheet, even while it is
 * still to be bought. Not started, the Library's own: Got it while still to be
 * bought, else Start (as today's ⋯ items do them). Done or dropped but still slotted: its status alone.
 */
function PlankAct({ item, all, today, reads }: { item: Work; all: Work[]; today: DateStr; reads: PlankReads }) {
  const size = useNarrow() ? "touch" : "sm";
  const def = workType(item.type);
  const act = actOn(item);
  switch (item.engagement) {
    case "IN_PROGRESS": {
      const own = reads.partsOf.get(item.id) ?? { parts: [], groups: [] };
      return <MainActButton work={stageEntryOf(item, reads.authors, own, all)} size={size} place="plank" />;
    }
    case "UNSTARTED":
      return item.acquisition === "WANTED" ? (
        <Button size={size} className="w-full" onClick={act("Got it", acquire("OWNED"))}>
          Got it
        </Button>
      ) : (
        <Button size={size} className="w-full" onClick={act(`${def.engagement.IN_PROGRESS}…`, start())}>
          {def.startVerb}
        </Button>
      );
    default:
      return <p className="text-muted-foreground text-xs">{tileStatus(item, { words: def.engagement, medium: def.parts, today }).text}</p>;
  }
}

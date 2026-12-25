import type { DateStr } from "@lifeline/core";
import { Badge, cn } from "@lifeline/ui";
import { DrawnBook, TileMoreButton } from "@lifeline/parts";
import { AlertTriangle, MoreHorizontal, ShoppingCart } from "lucide-react";
import { workType, type WorkTypeId } from "../domain/workTypes";
import type { Work } from "../domain/types";
import { isBuySignal, isStale, plank, slotAge } from "../domain/rules";
import { AuthorNames } from "./AuthorNames";
import { WorkActionsMenu } from "./WorkActions";

/**
 * The Nightstand on the Library's page (#807, ADR 0141): one plank per medium in
 * `media`, each its works in slot order drawn as books (`DrawnBook`, #806) and an
 * empty dashed place per free slot. The page decides which media show (`plankMedia`).
 */
export function Nightstand({ items, media, today, onOpen }: { items: Work[]; media: WorkTypeId[]; today: DateStr; onOpen: (m: Work) => void }) {
  if (media.length === 0) return null;
  return (
    <section aria-labelledby="nightstand-heading" className="grid gap-2">
      <h2 id="nightstand-heading" className="text-muted-foreground text-sm font-medium">
        Nightstand
      </h2>
      <div className="flex flex-wrap gap-x-6 gap-y-4">
        {media.map((t) => (
          <PlankOf key={t} items={items} type={t} today={today} onOpen={onOpen} />
        ))}
      </div>
    </section>
  );
}

/** One medium's plank: its name and count ("Books 4 of 5"), then its row of books on the wood, scrolling sideways by itself. */
function PlankOf({ items, type, today, onOpen }: { items: Work[]; type: WorkTypeId; today: DateStr; onOpen: (m: Work) => void }) {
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
        {/* px-1.5: room for the wood's overhang at both ends. */}
        <ul className="flex w-max min-w-full items-start gap-3 px-1.5 pb-1">
          {works.map((w) => (
            <PlankWork key={w.id} item={w} all={items} today={today} onOpen={onOpen} />
          ))}
          {free.map((s) => (
            <li key={`free-${s}`} data-free-slot={s} className="flex w-28 shrink-0 flex-col">
              {/* The same box as a drawn book, so an empty place stands as tall as its neighbours. */}
              <span className="flex aspect-4/5 w-full items-end justify-center">
                <span className="border-muted-foreground text-muted-foreground flex aspect-2/3 h-[90%] flex-col items-center justify-center rounded-sm border border-dashed text-xs">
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
  return <span aria-hidden="true" className="bg-plank border-plank-edge -mx-1.5 h-2.5 border-t-2" />;
}

/**
 * A work on a plank: its book (the button that opens its Work page, named
 * "Open <title>" as in the Gallery), then its title, its Authors (links), its slot
 * number and days in the slot (a warning from 60), "buy this" while it is still
 * wanted, and ⋯ with today's items.
 */
function PlankWork({ item, all, today, onOpen }: { item: Work; all: Work[]; today: DateStr; onOpen: (m: Work) => void }) {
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
      <AuthorNames item={item} className="text-muted-foreground line-clamp-2 text-xs" />
      <p className="text-muted-foreground mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs tabular-nums">
        <span>#{item.slot}</span>
        {age !== null && (
          <span data-stale={stale || undefined} className={cn("flex items-center gap-0.5", stale && "text-warning")}>
            {stale && <AlertTriangle className="size-3" />}
            {age}d<span className="sr-only"> in the slot</span>
          </span>
        )}
      </p>
      {isBuySignal(item) && (
        <Badge className="mt-1 gap-1">
          <ShoppingCart className="size-3" /> buy this
        </Badge>
      )}
    </li>
  );
}

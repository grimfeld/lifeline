import { useId, useMemo, useState, type Ref } from "react";
import {
  Button,
  Checkbox,
  cn,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Sheet,
  SheetContent,
  SheetTitle,
  SheetTrigger,
  Tip,
  usePhone,
} from "@lifeline/ui";
import {
  appById,
  CALENDAR_KINDS,
  heldKinds,
  registeredApps,
  useCurrentWorkspace,
  useTagVocabulary,
  useWorkspaceModules,
  type CalendarKind,
} from "@lifeline/core";
import { ListFilter, X } from "lucide-react";
import { TagPicker } from "../components/TagPicker";
import { setHiddenKinds, useHiddenKinds } from "./calendarHiddenKinds";

/** The kinds Filter lists in the current Workspace (`heldKinds`). */
function useHeldKinds(): CalendarKind[] {
  const modules = useWorkspaceModules();
  return useMemo(() => heldKinds(registeredApps(), modules), [modules]);
}

/**
 * What the general Calendar's views leave out: the kinds hidden on this device
 * that this Workspace can hold (a kind whose Module left the Workspace has no
 * switch, so it is not left out either). Until the Workspace has loaded, what
 * it holds is unknown: every hidden kind is left out, so none flashes, and
 * `all` (every kind it holds is off) stays false.
 */
export function useHiddenHeldKinds(): { hidden: CalendarKind[]; all: boolean } {
  const [hidden] = useHiddenKinds();
  const loaded = !!useCurrentWorkspace();
  const held = useHeldKinds();
  return useMemo(
    () => ({
      hidden: loaded ? hidden.filter((k) => held.includes(k)) : hidden,
      all: loaded && held.length > 0 && held.every((k) => hidden.includes(k)),
    }),
    [hidden, held, loaded],
  );
}

/**
 * A switch for each kind of item the Workspace can hold, on when it shows,
 * under the note that Time blockers have none: Filter's, and the Calendar's
 * Settings'. Each turns its kind off on this device, in every view of the
 * general Calendar.
 */
export function KindSwitches({ className }: { className?: string }) {
  const [hidden, setHidden] = useHiddenKinds();
  const held = useHeldKinds();
  const toggle = (kind: CalendarKind, on: boolean) =>
    setHidden(on ? hidden.filter((k) => k !== kind) : [...hidden, kind]);
  return (
    <>
      <p className="text-muted-foreground text-sm">
        Time blockers always stay, so you never plan over them.
      </p>
      <div
        className={cn("grid grid-cols-2 gap-1 cq-max-md:grid-cols-1", className)}
      >
        {CALENDAR_KINDS.filter((k) => held.includes(k.id)).map((k) => {
          const color = appById(k.appId)?.color;
          return (
            <label
              key={k.id}
              className="hover:bg-accent flex min-w-0 items-center gap-2 rounded-md px-2 py-1.5 text-sm cq-max-md:min-h-11"
            >
              <Checkbox
                checked={!hidden.includes(k.id)}
                onCheckedChange={(c) => toggle(k.id, c === true)}
              />
              {/* The kind's colour, as its items wear it on the Calendar. */}
              <span
                className="size-2 shrink-0 rounded-full"
                style={{ background: color }}
                aria-hidden
              />
              <span className="min-w-0">{k.title}</span>
            </label>
          );
        })}
      </div>
    </>
  );
}

/** The panel takes the focus, not its Tag field: that would open its suggestions over the switches. */
function focusPanel(e: Event) {
  e.preventDefault();
  (e.currentTarget as HTMLElement | null)?.focus();
}

/**
 * **Filter**, in the general Calendar's row of controls: the Tags to narrow
 * to, and a switch for each kind of item. It opens beside the page on the desk
 * and as a sheet on a phone, Done and Clear pinned at its foot. The button says
 * when something is hidden. A Module's Calendar has the Tags bar instead.
 */
export function CalendarFilter({
  tags,
  onTags,
  triggerRef,
}: {
  tags: string[];
  onTags: (tags: string[]) => void;
  /** Filter's button, for what hands it the focus. */
  triggerRef?: Ref<HTMLButtonElement>;
}) {
  const isPhone = usePhone();
  const [open, setOpen] = useState(false);
  const { hidden } = useHiddenHeldKinds();
  const vocab = useTagVocabulary();
  const titleId = useId();
  const tagsId = useId();
  const active = tags.length > 0 || hidden.length > 0;

  const clear = () => {
    onTags([]);
    setHiddenKinds([]);
  };

  const body = (
    <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
      <section className="flex min-w-0 flex-col gap-2" aria-labelledby={tagsId}>
        <h2 id={tagsId} className="text-muted-foreground text-sm font-medium">
          Only these Tags
        </h2>
        {vocab.length === 0 && tags.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            Nothing is tagged yet.
          </p>
        ) : (
          <TagPicker
            aria-label="Filter by tag"
            value={tags}
            onChange={onTags}
            placeholder="Filter by tag…"
            className="w-full min-w-0"
          />
        )}
      </section>
      <section className="flex min-w-0 flex-col gap-2" aria-label="Show">
        <KindSwitches />
      </section>
    </div>
  );
  const foot = (
    <div className="flex shrink-0 gap-2 border-t p-3">
      <Button
        className="flex-1"
        size={isPhone ? "touch" : "default"}
        onClick={() => setOpen(false)}
      >
        Done
      </Button>
      <Button
        className="flex-1"
        size={isPhone ? "touch" : "default"}
        variant="outline"
        onClick={clear}
      >
        Clear
      </Button>
    </div>
  );

  const label = tags.length ? `Filter: ${tags.length}` : "Filter";
  const button = (
    // Its name says something is hidden too, so a narrowed Calendar never looks complete.
    <Button
      ref={triggerRef}
      size={isPhone ? "touch" : "default"}
      variant={active ? "secondary" : "outline"}
      aria-label={active ? `${label}, on` : undefined}
    >
      <ListFilter />
      {label}
      {active && (
        <span className="bg-primary size-1.5 rounded-full" aria-hidden />
      )}
    </Button>
  );

  if (isPhone) {
    return (
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger asChild>{button}</SheetTrigger>
        <SheetContent
          side="bottom"
          aria-describedby={undefined}
          className="overflow-hidden"
          tabIndex={-1}
          onOpenAutoFocus={focusPanel}
        >
          <SheetTitle>Filter</SheetTitle>
          {body}
          {foot}
        </SheetContent>
      </Sheet>
    );
  }
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{button}</PopoverTrigger>
      {/* As tall as its switches, up to what fits under the button: the body scrolls, Done and Clear stay. */}
      <PopoverContent
        tabIndex={-1}
        onOpenAutoFocus={focusPanel}
        role="dialog"
        aria-labelledby={titleId}
        align="end"
        className="flex max-h-[min(36rem,var(--radix-popover-content-available-height))] w-[min(24rem,calc(100vw-2rem))] flex-col p-0"
      >
        <div className="flex shrink-0 items-center justify-between gap-2 px-4 pt-3">
          <h2 id={titleId} className="title-part-sm font-medium">
            Filter
          </h2>
          <Tip label="Close">
            <Button size="icon" variant="ghost" onClick={() => setOpen(false)}>
              <X />
            </Button>
          </Tip>
        </div>
        {body}
        {foot}
      </PopoverContent>
    </Popover>
  );
}

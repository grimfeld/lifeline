import { useId, useMemo, useState } from "react";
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
  usePhone,
} from "@lifeline/ui";
import {
  appById,
  CALENDAR_KINDS,
  heldKinds,
  registeredApps,
  useTagVocabulary,
  useWorkspaceModules,
  type CalendarKind,
} from "@lifeline/core";
import { ListFilter } from "lucide-react";
import { TagPicker } from "../components/TagPicker";
import { useHiddenKinds } from "./calendarHiddenKinds";

/** The kinds Filter lists in the current Workspace (`heldKinds`). */
export function useHeldKinds(): CalendarKind[] {
  const modules = useWorkspaceModules();
  return useMemo(() => heldKinds(registeredApps(), modules), [modules]);
}

/**
 * The kinds hidden on this device that this Workspace can hold: what the
 * general Calendar's views leave out. A kind whose Module left the Workspace
 * has no switch, so it is not left out either.
 */
export function useShownHidden(): CalendarKind[] {
  const [hidden] = useHiddenKinds();
  const held = useHeldKinds();
  return useMemo(() => hidden.filter((k) => held.includes(k)), [hidden, held]);
}

/**
 * A switch for each kind of item the Workspace can hold, on when it shows:
 * Filter's, and the Calendar's Settings'. Each turns its kind off on this
 * device, in every view of the general Calendar. Time blockers have none.
 */
export function KindSwitches({ className }: { className?: string }) {
  const [hidden, setHidden] = useHiddenKinds();
  const held = useHeldKinds();
  const toggle = (kind: CalendarKind, on: boolean) =>
    setHidden(on ? hidden.filter((k) => k !== kind) : [...hidden, kind]);
  return (
    <div
      className={cn("grid grid-cols-2 gap-1 cq-max-md:grid-cols-1", className)}
    >
      {CALENDAR_KINDS.filter((k) => held.includes(k.id)).map((k) => {
        const color = appById(k.appId)?.color;
        return (
          <label
            key={k.id}
            className="hover:bg-accent flex min-w-0 items-center gap-2 rounded-md px-2 py-1.5 text-sm"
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
  );
}

/**
 * **Filter**, in the Calendar's row of controls: the Tags to narrow to, and
 * (in the general Calendar) a switch for each kind of item. It opens beside
 * the page on the desk and as a sheet on a phone, Done and Clear pinned at its
 * foot. The button says when something is hidden. House's Calendar has the
 * Tags only (`kinds` off).
 */
export function CalendarFilter({
  tags,
  onTags,
  kinds,
}: {
  tags: string[];
  onTags: (tags: string[]) => void;
  /** The general Calendar's kind switches; a Module's Calendar has none. */
  kinds: boolean;
}) {
  const isPhone = usePhone();
  const [open, setOpen] = useState(false);
  const [, setHidden] = useHiddenKinds();
  const hiding = useShownHidden();
  const vocab = useTagVocabulary();
  const tagsId = useId();
  const kindsId = useId();
  const active = tags.length > 0 || (kinds && hiding.length > 0);

  const clear = () => {
    onTags([]);
    if (kinds) setHidden([]);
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
      {kinds && (
        <section
          className="flex min-w-0 flex-col gap-2"
          aria-labelledby={kindsId}
        >
          <h2
            id={kindsId}
            className="text-muted-foreground text-sm font-medium"
          >
            Show
          </h2>
          <KindSwitches />
          <p className="text-muted-foreground text-sm">
            Time blockers always stay, so you never plan over them.
          </p>
        </section>
      )}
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
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            (e.currentTarget as HTMLElement | null)?.focus();
          }}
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
        // The panel takes the focus, not its Tag field: that would open its suggestions over the switches.
        tabIndex={-1}
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          (e.currentTarget as HTMLElement | null)?.focus();
        }}
        role="dialog"
        aria-label="Filter"
        align="end"
        className="flex max-h-[min(36rem,var(--radix-popover-content-available-height))] w-[min(24rem,calc(100vw-2rem))] flex-col p-0"
      >
        {body}
        {foot}
      </PopoverContent>
    </Popover>
  );
}

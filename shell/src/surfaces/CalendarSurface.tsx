import { useEffect, useRef, useState, type ReactNode } from "react";
import { useSearchParams } from "react-router";
import {
  Button,
  cn,
  DatePickerButton,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
  PageHeader,
  useNarrow,
  usePhone,
  PhoneDock,
  useSwipe,
} from "@lifeline/ui";
import {
  CALENDAR_VIEW_TITLES,
  CALENDAR_VIEWS,
  composeTagFilter,
  formatHuman,
  isCalendarView,
  isDateStr,
  parts,
  stepView,
  todayStr,
  useSurfaceScope,
  viewDays,
  type CalendarKind,
  type CalendarView,
  type DateStr,
  type TagFilter,
} from "@lifeline/core";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { calendarView, remember } from "./calendarOpening";
import { setHiddenKinds } from "./calendarHiddenKinds";
import { CalendarFilter, useHiddenHeldKinds } from "./CalendarFilter";
import { TagFilterBar } from "../components/TagFilterBar";
import { ScheduleView } from "./ScheduleView";
import { MonthView } from "./MonthView";
import { UpcomingView } from "./UpcomingView";

const NO_KINDS: readonly CalendarKind[] = [];

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

/** What every view of the Calendar is handed: the day in view and how to move it. */
export interface CalendarCtx {
  view: CalendarView;
  /** The day in view (ADR 0063): kept across views, carried in `?d=`. */
  anchor: DateStr;
  today: DateStr;
  /** The days this view shows for the day in view. */
  days: DateStr[];
  tags: TagFilter;
  /** The kinds of item Filter hides on this device (the general Calendar's only): the views leave them out. */
  hidden: readonly CalendarKind[];
  /** The device: touch wording and gestures. Layout asks `narrow`. */
  isMobile: boolean;
  /** The Window is narrow: stacked, compact layout. */
  narrow: boolean;
  /** Move the day in view, and the view with it when one is named. */
  go: (d: DateStr, view?: CalendarView) => void;
  /** Open one day: in Day view where this Calendar offers it, else Upcoming from that day. */
  openDay: (d: DateStr) => void;
  /** The Calendar's header, with whatever the view adds to its controls. The controls are in the phone dock on a phone. */
  header: (extra?: ReactNode) => ReactNode;
}

function label(view: CalendarView, days: DateStr[], anchor: DateStr): string {
  switch (view) {
    case "day":
      return formatHuman(anchor);
    case "3day":
    case "week":
      return `${formatHuman(days[0] ?? anchor)} – ${formatHuman(days.at(-1) ?? anchor)}`;
    case "month": {
      const { y, m } = parts(anchor);
      return `${MONTHS[m - 1]} ${y}`;
    }
    case "upcoming":
      return `From ${formatHuman(anchor)}`;
  }
}

/**
 * The **Calendar** (ADR 0063): the one Surface for time, its views switched in
 * place — Upcoming · Day · 3 Day · Week · Month. Day, 3 Day and Week are the
 * Schedule; Month and Upcoming are day-granular. The general Calendar's views
 * are its places (`CalendarPage`, ADR 0152), which hold its Tag
 * filter (`tagFilter`) across them; a Module's keeps its own tabs.
 *
 * The view and the day in view live in the URL, so a link opens exactly what
 * was seen. With no view named, the Calendar opens on the one it last showed
 * on this device — a memory the Calendar keeps per place, not the Phone bar
 * slot (which goes where it points): the general Calendar and a Module's lens
 * never change each other.
 *
 * Embedded in a Module it is that Module's lens: the Surface scope narrows
 * what the hooks return, and `views` narrows what it offers.
 */
export function CalendarSurface({
  views = CALENDAR_VIEWS.map((v) => v.id),
  tagFilter: held,
}: {
  views?: CalendarView[];
  /** The Tag filter, held by the places around the Calendar; unset, the Calendar holds its own. */
  tagFilter?: [string[], (tags: string[]) => void];
}) {
  const [params, setParams] = useSearchParams();
  const isMobile = usePhone();
  const narrow = useNarrow();
  const scope = useSurfaceScope();
  const place = scope?.moduleId ?? "general";
  const today = todayStr();

  const asked = params.get("view");
  const view = calendarView(asked, place, isMobile, views);
  const askedDay = params.get("d");
  const anchor: DateStr = isDateStr(askedDay) ? askedDay : today;
  const days = viewDays(view, anchor);

  useEffect(() => remember(place, view, isMobile), [place, view, isMobile]);

  const go = (d: DateStr, v: CalendarView = view) => setParams({ view: v, ...(d === today ? {} : { d }) });
  const openDay = (d: DateStr) => go(d, views.includes("day") ? "day" : "upcoming");

  // The Tag filter holds across views, as the day does.
  const own = useState<string[]>([]);
  const [tagFilter, setTagFilter] = held ?? own;
  const tags = composeTagFilter(tagFilter);
  // Kinds switched off in Filter, kept on this device; a Module's Calendar has no switches.
  const hiddenHeld = useHiddenHeldKinds();
  const hidden = scope ? NO_KINDS : hiddenHeld.hidden;
  const hidingAll = !scope && hiddenHeld.all;
  const filterButton = useRef<HTMLButtonElement>(null);

  const pageable = view !== "upcoming";
  // A quick horizontal flick pages the view on a phone; only the dock's
  // controls (`data-no-swipe`) stop one.
  const swipe = useSwipe((by) => go(stepView(view, anchor, by)), isMobile && pageable, { exclude: "marked" });

  const viewTitle = CALENDAR_VIEW_TITLES[view];
  // The general Calendar's views are places (ADR 0152), so its title only
  // names the one shown, and its dates; the browser tab says "Calendar".
  const generalTitle = (
    <PageHeader
      documentTitle="Calendar"
      title={
        <span className="flex flex-wrap items-baseline gap-x-1.5">
          <span>{viewTitle}</span>
          <span className="text-muted-foreground text-sm font-normal">{label(view, days, anchor)}</span>
        </span>
      }
    />
  );
  // On a phone the title stays on top, for reading, away from the controls in the dock.
  const phoneTitle = isMobile && !scope && generalTitle;

  const controls = (extra?: ReactNode) => (
    // On a phone the controls are in the dock above the Phone bar, under the
    // thumb; on the desk they head the view. Swipes never start in them: they
    // scroll sideways on their own.
    <PhoneDock>
      <div className="flex flex-wrap items-center gap-2" data-no-swipe>
        {isMobile ? (
          // A Module's Calendar on a phone switches its views from a menu under the title, as in Google's.
          scope && (
            <PageHeader
              title={
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button type="button" className="flex items-baseline gap-1.5 text-left" aria-label="Change view">
                      <span>{viewTitle}</span>
                      <span className="text-muted-foreground text-sm font-normal">{label(view, days, anchor)}</span>
                      <ChevronDown className="text-muted-foreground size-4 self-center" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start">
                    <DropdownMenuRadioGroup value={view} onValueChange={(v) => isCalendarView(v) && go(anchor, v)}>
                      {CALENDAR_VIEWS.filter((v) => views.includes(v.id)).map((v) => (
                        <DropdownMenuRadioItem key={v.id} value={v.id}>
                          {v.title}
                        </DropdownMenuRadioItem>
                      ))}
                    </DropdownMenuRadioGroup>
                  </DropdownMenuContent>
                </DropdownMenu>
              }
            />
          )
        ) : scope ? (
          <>
            <PageHeader title="Calendar" />
            <span className="text-muted-foreground text-sm">{label(view, days, anchor)}</span>
          </>
        ) : (
          generalTitle
        )}
        {/* On a phone the controls fill what's left of the line (or the next one), Today taking the slack */}
        <div className="ml-auto flex items-center gap-1 max-md:flex-1">
          {scope && <TagFilterBar value={tagFilter} onChange={setTagFilter} className="mr-2" />}
          {/* A Module's Calendar switches its views here; the general one's are its places. */}
          {!isMobile && scope && views.length > 1 && (
            <div className="bg-muted/60 mr-2 flex gap-0.5 rounded-lg p-0.5" role="tablist" aria-label="View">
              {CALENDAR_VIEWS.filter((v) => views.includes(v.id)).map((v) => (
                <button
                  type="button"
                  key={v.id}
                  role="tab"
                  aria-selected={view === v.id}
                  className={cn("rounded-md px-2 py-1 text-xs font-medium", view === v.id ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground")}
                  onClick={() => go(anchor, v.id)}
                >
                  {v.title}
                </button>
              ))}
            </div>
          )}
          {pageable && (
            <Button size="icon" variant="outline" onClick={() => go(stepView(view, anchor, -1))} aria-label="Previous">
              <ChevronLeft />
            </Button>
          )}
          <Button variant="outline" className="max-md:flex-1" onClick={() => go(today)}>
            Today
          </Button>
          {pageable && (
            <Button size="icon" variant="outline" onClick={() => go(stepView(view, anchor, 1))} aria-label="Next">
              <ChevronRight />
            </Button>
          )}
          <DatePickerButton aria-label="Jump to date" size="icon" value={anchor} onPick={(d) => go(d)} />
          {!scope && <CalendarFilter tags={tagFilter} onTags={setTagFilter} triggerRef={filterButton} />}
          {extra}
        </div>
      </div>
    </PhoneDock>
  );

  const header = (extra?: ReactNode) => (
    <>
      {phoneTitle}
      {controls(extra)}
      {/* The status region stays mounted, out of sight while empty, so the message is announced when it comes. */}
      {!scope && (
        <div className={cn(hidingAll ? "text-muted-foreground flex flex-wrap items-center gap-2 rounded-lg border px-3 py-2 text-sm" : "sr-only")}>
          <span role="status" className="min-w-0 flex-1">
            {hidingAll && "Filter is hiding everything: every kind of item is switched off."}
          </span>
          {hidingAll && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                // The button leaves with the message: Filter, which did the hiding, takes the focus.
                filterButton.current?.focus();
                setHiddenKinds([]);
              }}
            >
              Show everything
            </Button>
          )}
        </div>
      )}
    </>
  );

  const ctx: CalendarCtx = { view, anchor, today, days, tags, hidden, isMobile, narrow, go, openDay, header };

  return (
    <div className="h-full" {...swipe}>
      {view === "upcoming" ? <UpcomingView ctx={ctx} /> : view === "month" ? <MonthView ctx={ctx} /> : <ScheduleView ctx={ctx} />}
    </div>
  );
}

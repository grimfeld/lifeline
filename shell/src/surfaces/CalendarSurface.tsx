import { useEffect, useState, type ReactNode } from "react";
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
  CALENDAR_FRESH_VIEW,
  CALENDAR_VIEWS,
  composeTagFilter,
  formatHuman,
  isCalendarView,
  parts,
  stepView,
  todayStr,
  useSurfaceScope,
  viewDays,
  type CalendarView,
  type DateStr,
  type TagFilter,
} from "@lifeline/core";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { TagFilterBar } from "../components/TagFilterBar";
import { TimeAppLinks } from "./TimeAppLinks";
import { ScheduleView } from "./ScheduleView";
import { MonthView } from "./MonthView";
import { UpcomingView } from "./UpcomingView";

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
  /** The device: touch wording and gestures. Layout asks `narrow`. */
  isMobile: boolean;
  /** The Window is narrow: stacked, compact layout. */
  narrow: boolean;
  /** Move the day in view, and the view with it when one is named. */
  go: (d: DateStr, view?: CalendarView) => void;
  /** Open one day: in Day view where this Calendar offers it, else Upcoming from that day. */
  openDay: (d: DateStr) => void;
  /**
   * The Calendar's header, with whatever the view adds to its controls, and a
   * row of its own beneath them. In the phone dock on a phone.
   */
  header: (extra?: ReactNode, below?: ReactNode) => ReactNode;
}

const rememberKey = (place: string) => `lifeline:calendar-view:${place}`;

/** The view the Calendar last showed on this device, in this place; null on a device that never showed it. */
export function remembered(place: string): CalendarView | null {
  try {
    const v = localStorage.getItem(rememberKey(place));
    return isCalendarView(v) ? v : null;
  } catch {
    return null;
  }
}

/**
 * The view the Calendar opens on when its address names none: the one it last
 * showed on this device, else a fresh device's (`CALENDAR_FRESH_VIEW`).
 */
export function openingView(place: string, isMobile: boolean): CalendarView {
  return remembered(place) ?? (isMobile ? CALENDAR_FRESH_VIEW.phone : CALENDAR_FRESH_VIEW.desk);
}

function remember(place: string, view: CalendarView) {
  try {
    localStorage.setItem(rememberKey(place), view);
  } catch {
    // Private mode or blocked storage: the Calendar just opens on its default next time.
  }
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
 * are places of its frame (`CalendarPage`, ADR 0152), which holds its Tag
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
  /** The Tag filter, held by the frame around the Calendar; unset, the Calendar holds its own. */
  tagFilter?: [string[], (tags: string[]) => void];
}) {
  const [params, setParams] = useSearchParams();
  const isMobile = usePhone();
  const narrow = useNarrow();
  const scope = useSurfaceScope();
  const place = scope?.moduleId ?? "general";
  const today = todayStr();

  const asked = params.get("view");
  const fresh = isMobile ? CALENDAR_FRESH_VIEW.phone : CALENDAR_FRESH_VIEW.desk;
  const view: CalendarView = [asked, remembered(place), fresh, views[0]].find(
    (v): v is CalendarView => isCalendarView(v) && views.includes(v),
  )!;
  const anchor: DateStr = /^\d{4}-\d{2}-\d{2}$/.test(params.get("d") ?? "") ? params.get("d")! : today;
  const days = viewDays(view, anchor);

  useEffect(() => remember(place, view), [place, view]);

  const go = (d: DateStr, v: CalendarView = view) => setParams({ view: v, ...(d === today ? {} : { d }) });
  const openDay = (d: DateStr) => go(d, views.includes("day") ? "day" : "upcoming");

  // The Tag filter holds across views, as the day does.
  const own = useState<string[]>([]);
  const [tagFilter, setTagFilter] = held ?? own;
  const tags = composeTagFilter(tagFilter);

  const pageable = view !== "upcoming";
  // A quick horizontal flick pages the view on a phone; only the dock's
  // controls (`data-no-swipe`) stop one.
  const swipe = useSwipe((by) => go(stepView(view, anchor, by)), isMobile && pageable, { exclude: "marked" });

  const header = (extra?: ReactNode, below?: ReactNode) => (
    // On a phone the header is the controls in the dock above the Phone bar,
    // under the thumb; on the desk it heads the view. Swipes never start in it:
    // its controls scroll sideways on their own.
    <PhoneDock>
      <div className="flex flex-wrap items-center gap-2" data-no-swipe>
        {isMobile ? (
          // A phone has no width for five segments: the views are a menu under the title, as in Google's.
          <PageHeader
            title={
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button type="button" className="flex items-baseline gap-1.5 text-left" aria-label="Change view">
                    <span>{CALENDAR_VIEWS.find((v) => v.id === view)!.title}</span>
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
        ) : (
          <>
            <PageHeader title="Calendar" />
            <span className="text-muted-foreground text-sm">{label(view, days, anchor)}</span>
          </>
        )}
        {/* On a phone the controls fill what's left of the line (or the next one), Today taking the slack */}
        <div className="ml-auto flex items-center gap-1 max-md:flex-1">
          <TagFilterBar value={tagFilter} onChange={setTagFilter} className="mr-2" />
          {/* On the desk Events is a place of the frame; a phone keeps its button until its row of places comes. */}
          {isMobile && <TimeAppLinks />}
          {/* A Module's Calendar switches its views here; the general one's are places of its frame. */}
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
          {extra}
        </div>
      </div>
      {below}
    </PhoneDock>
  );

  const ctx: CalendarCtx = { view, anchor, today, days, tags, isMobile, narrow, go, openDay, header };

  return (
    <div className="h-full" {...swipe}>
      {view === "upcoming" ? <UpcomingView ctx={ctx} /> : view === "month" ? <MonthView ctx={ctx} /> : <ScheduleView ctx={ctx} />}
    </div>
  );
}

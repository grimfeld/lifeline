import { Suspense, useState, type ComponentType } from "react";
import { Link, Navigate, Route, Routes, useLocation } from "react-router";
import { cn, ScreenLoading, usePhone } from "@lifeline/ui";
import { CALENDAR_PLACES, LEGACY_EVENTS_PATH, calendarPlaceHref, calendarPlaceOf, screenRoute, screensOf, type CalendarPlace } from "@lifeline/core";
import { CalendarCheck, CalendarRange, Columns3, Grid3x3, List, Settings, Square } from "lucide-react";
import { RouteBoundary } from "../components/ErrorBoundary";
import { navRowClass } from "../modules/RawDataLinks";
import { TabRow } from "../modules/handModule";
import { CalendarSurface, openingView } from "./CalendarSurface";
import { CalendarSettings } from "./CalendarSettings";

const ICONS: Record<CalendarPlace, ComponentType<{ className?: string }>> = {
  upcoming: List,
  day: Square,
  "3day": Columns3,
  week: CalendarRange,
  month: Grid3x3,
  events: CalendarCheck,
  settings: Settings,
};

/** Events: the Calendar App's screen, registered at its old address, shown here as a place. */
function EventsPlace() {
  const Screen = screensOf().find((s) => screenRoute(s) === LEGACY_EVENTS_PATH)?.component;
  return Screen ? <Screen /> : <Navigate to="/calendar" replace />;
}

/** What each place link needs: where it goes, and whether it is the current one. */
interface PlaceLinkProps {
  place: (typeof CALENDAR_PLACES)[number];
  href: string;
  current: boolean;
}

/**
 * The general Calendar in a Module's frame (ADR 0152): its places down the
 * left of its Window (the views, Events, and Settings at the foot), a row of
 * them above the view in a narrow Window, and the place itself. Its own frame
 * rather than `handModule`'s: that one builds `/module/…` addresses and marks
 * a place by its path alone, while the views differ only by `?view=`.
 *
 * The frame stays mounted from place to place, so it holds the Tag filter
 * across them, Events and Settings included; each view's link keeps the day in view,
 * which Events and Settings remember from the view they were opened from. On a phone it
 * draws no places yet: the view menu under the title stays.
 */
export function CalendarPage() {
  const { pathname, search } = useLocation();
  const isPhone = usePhone();
  const [tagFilter, setTagFilter] = useState<string[]>([]);
  // The day in view, from the view's address; kept while Events or Settings is open, so their links go back to it.
  const [anchor, setAnchor] = useState<string | undefined>(undefined);
  const onView = pathname === "/calendar" || pathname === "/calendar/";
  const d = new URLSearchParams(search).get("d") ?? undefined;
  if (onView && d !== anchor) setAnchor(d);

  const current = calendarPlaceOf(pathname, search, openingView("general", isPhone));
  const links: PlaceLinkProps[] = CALENDAR_PLACES.map((place) => ({
    place,
    href: calendarPlaceHref(place.id, onView ? d : anchor),
    current: place.id === current,
  }));
  const [settings, views] = [links.filter((l) => l.place.id === "settings"), links.filter((l) => l.place.id !== "settings")];

  return (
    <>
      {!isPhone && (
        <aside className="bg-sidebar text-sidebar-foreground places-focus flex w-56 shrink-0 flex-col border-r cq-max-md:hidden">
          <nav aria-label="Calendar" className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-2">
            <div className="px-2 pt-1 text-base font-semibold tracking-tight">Calendar</div>
            <div className="flex flex-col gap-0.5">
              {views.map((l) => (
                <SidebarLink key={l.place.id} {...l} />
              ))}
            </div>
            <div className="mt-auto flex flex-col gap-0.5">
              {settings.map((l) => (
                <SidebarLink key={l.place.id} {...l} />
              ))}
            </div>
          </nav>
        </aside>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        {!isPhone && (
          <TabRow current={current}>
            {links.map((l) => (
              <RowLink key={l.place.id} {...l} />
            ))}
          </TabRow>
        )}
        <main className="min-h-0 min-w-0 flex-1 overflow-y-auto">
          <RouteBoundary>
            <Suspense fallback={<ScreenLoading />}>
              <Routes>
                <Route index element={<CalendarSurface tagFilter={[tagFilter, setTagFilter]} />} />
                <Route path="events" element={<EventsPlace />} />
                <Route path="settings" element={<CalendarSettings />} />
                <Route path="*" element={<Navigate to="/calendar" replace />} />
              </Routes>
            </Suspense>
          </RouteBoundary>
        </main>
      </div>
    </>
  );
}

function SidebarLink({ place, href, current }: PlaceLinkProps) {
  const Icon = ICONS[place.id];
  return (
    <Link to={href} aria-current={current ? "page" : undefined} className={navRowClass({ isActive: current })}>
      <Icon className="size-4 shrink-0" /> {place.title}
    </Link>
  );
}

/** A place in a narrow Window's row: a pill in a thumb's 44 px, as a Module's. */
function RowLink({ place, href, current }: PlaceLinkProps) {
  const Icon = ICONS[place.id];
  return (
    <Link to={href} aria-current={current ? "page" : undefined} className="flex min-h-11 shrink-0 items-center">
      <span
        className={cn(
          "flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs whitespace-nowrap",
          current ? "bg-sidebar-accent text-sidebar-accent-foreground border-transparent font-medium" : "text-sidebar-muted-foreground",
        )}
      >
        <Icon className="size-3.5" /> {place.title}
      </span>
    </Link>
  );
}


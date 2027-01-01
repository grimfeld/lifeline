import { Suspense, useState, type ComponentType } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router";
import { PhoneDock, ScreenLoading, usePhone } from "@lifeline/ui";
import { CALENDAR_PLACES, calendarPlaceHref, calendarPlaceOf, isCalendarView, isDateStr, screensOf, type CalendarPlace } from "@lifeline/core";
import { CalendarCheck, CalendarRange, Columns3, Grid3x3, List, Settings, Square } from "lucide-react";
import { RouteBoundary } from "../components/ErrorBoundary";
import { EqualTabLink, PillPlaceLink, PlacesSidebar, SidebarPlaces, TabRow, type PlaceItem } from "../modules/handModule";
import { CalendarSurface } from "./CalendarSurface";
import { openingView } from "./calendarOpening";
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

/** Events: the Calendar App's screen, shown here as a place. */
function EventsPlace() {
  const Screen = screensOf().find((s) => s.id === "calendar.events")?.component;
  return Screen ? <Screen /> : <Navigate to="/calendar" replace />;
}

/**
 * The general Calendar's places (ADR 0152), in the shared Module shell's
 * parts: its places down the left of its Window (the views, Events, and
 * Settings at the foot), a row of them above the view in a narrow Window, and
 * the place itself. It works out which place is current itself: the views
 * differ only by `?view=`, where a Module's places differ by path.
 *
 * It stays mounted from place to place, so it holds the Tag filter
 * across them, Events and Settings included; each view's link keeps the day in view,
 * which Events and Settings remember from the view they were opened from. On a phone the
 * places are one row of seven equal tabs in the Phone dock, above Core's
 * Phone bar (ADR 0152).
 */
export function CalendarPage() {
  const { pathname, search } = useLocation();
  const isPhone = usePhone();
  const [tagFilter, setTagFilter] = useState<string[]>([]);
  // The day in view, from the view's address; kept while Events or Settings is open, so their links go back to it.
  const [anchor, setAnchor] = useState<string | undefined>(undefined);
  const current = calendarPlaceOf(pathname, search, openingView("general", isPhone));
  const onView = isCalendarView(current);
  const asked = new URLSearchParams(search).get("d");
  const d = isDateStr(asked) ? asked : undefined;
  if (onView && d !== anchor) setAnchor(d);

  const items: PlaceItem[] = CALENDAR_PLACES.map((place) => ({
    key: place.id,
    href: calendarPlaceHref(place.id, onView ? d : anchor),
    title: place.title,
    icon: ICONS[place.id],
    current: place.id === current,
  }));
  const settingsItems = items.filter((i) => i.key === "settings");
  const otherItems = items.filter((i) => i.key !== "settings");

  return (
    <div data-surface="calendar" className="flex min-h-0 min-w-0 flex-1">
      {!isPhone && (
        <PlacesSidebar title="Calendar" label="Calendar" items={otherItems}>
          <SidebarPlaces items={settingsItems} className="mt-auto" />
        </PlacesSidebar>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* A narrow Window: the places as a row, where the sidebar (and its nav) is hidden. */}
        {!isPhone && (
          <nav aria-label="Calendar" className="cq-md:hidden">
            <TabRow current={current}>
              {items.map((item) => (
                <PillPlaceLink key={item.key} item={item} />
              ))}
            </TabRow>
          </nav>
        )}
        {isPhone && (
          <PhoneDock slot="module">
            <nav aria-label="Calendar" data-calendar-tabs className="bg-places-row places-focus flex gap-px px-1">
              {items.map((item) => (
                <EqualTabLink key={item.key} item={item} small />
              ))}
            </nav>
          </PhoneDock>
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
    </div>
  );
}

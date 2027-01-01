import { Suspense, type ReactNode } from "react";
import { Navigate, Route, Routes, useLocation, useParams, useSearchParams } from "react-router";
import { lazyChunk, ScreenLoading, usePhone } from "@lifeline/ui";
import { HANDOFF_DONE_PATH, HANDOFF_PATH } from "@lifeline/handoff";
import { EVENTS_PATH, LEGACY_EVENTS_PATH, MODULES, appById, frames, screenRoute, screensOf, useCurrentWorkspaceId, type AppScreenDef, type FrameDef } from "@lifeline/core";
import { CalendarPage } from "./surfaces/CalendarPlaces";
import { UserScreenPage } from "./screens/UserScreenPage";
import { ScreensIndex } from "./screens/ScreensIndex";
import { BasePage } from "./bases/BasePage";
import { BasesIndex } from "./bases/BasesIndex";
import { SettingsPage } from "./settings/SettingsPage";
import { MacrosPage } from "./settings/MacrosPage";
import { KeysPage } from "./settings/KeysPage";
import { ModulePage } from "./modules/ModulePage";
import { FrameLayout, ModuleLayout } from "./modules/ModuleLayout";
import { FALLBACK_PLACE, lastPlace } from "./nav/resume";
import { HandoffPage, HandoffSaved } from "./handoff/HandoffPage";
import { RouteBoundary } from "./components/ErrorBoundary";
import { PhoneHub } from "./mobile/PhoneHub";
import { PlaceTheme } from "./theme/placeTheme";

// The heavier Surfaces load when first visited, not with the shell (CR-23).
const MapPage = lazyChunk(() => import("./surfaces/MapPage").then((m) => ({ default: m.MapPage })));
const GraphPage = lazyChunk(() => import("./surfaces/GraphPage").then((m) => ({ default: m.GraphPage })));
// The Guide's pages are ~180 KB of Markdown: they come with the Guide, not the shell.
const GuidePage = lazyChunk(() => import("./guide/GuidePage").then((m) => ({ default: m.GuidePage })));

/** `/` resumes the last place this device stood in this Workspace (ADR 0057). */
function ResumeRedirect() {
  const workspaceId = useCurrentWorkspaceId();
  return <Navigate to={lastPlace(workspaceId)} replace />;
}

/** The Journal left the Vault for its own interface (ADR 0068): an old link lands on the same day. */
function LegacyJournalRedirect() {
  const [params] = useSearchParams();
  const d = params.get("d");
  return <Navigate to={`/app/journal${d ? `?d=${d}` : ""}`} replace />;
}

function LegacyNoteRedirect() {
  const { id } = useParams<{ id: string }>();
  return <Navigate to={`/vault/d/${id}`} replace />;
}

function LegacyVaultRedirect() {
  const { "*": rest } = useParams();
  return <Navigate to={`/vault/${rest ?? ""}`.replace("/vault/n/", "/vault/d/")} replace />;
}

/**
 * The Week planner and the Schedule are views of the Calendar now (ADR 0063):
 * an old link lands on the matching view, the day kept.
 */
function LegacyTimeRedirect({ view }: { view: "week" | "schedule" }) {
  const [params] = useSearchParams();
  const d = params.get("d");
  const to = view === "week" || params.get("view") === "week" ? "week" : "day";
  return <Navigate to={`/calendar?view=${to}${d ? `&d=${d}` : ""}`} replace />;
}

/** Events is a place of the Calendar now (ADR 0152): an old link lands there, on the tab it named. */
function LegacyEventsRedirect() {
  const { search } = useLocation();
  return <Navigate to={`${EVENTS_PATH}${search}`} replace />;
}

/** The phone's Hub grid (#664). The desk's Hub is the page itself: there, `/hub` is the desk as it was. */
function HubPlace() {
  return usePhone() ? <CorePage><PhoneHub /></CorePage> : <Navigate to="/" replace />;
}

/** A Core destination — a general Surface, the Bases, Screens, Settings, the Guide: no chrome of its own. A throw below shows the broken-page message, not a blank shell (#301). */
function CorePage({ children }: { children: ReactNode }) {
  return (
    <main className="min-w-0 flex-1 overflow-y-auto">
      <RouteBoundary>
        <Suspense fallback={<ScreenLoading />}>{children}</Suspense>
      </RouteBoundary>
    </main>
  );
}

/** An App screen, which loads on first visit (ADR 0099): a delayed spinner holds its place meanwhile. */
function AppScreen({ screen }: { screen: AppScreenDef }) {
  const Component = screen.component;
  return (
    <Suspense fallback={<ScreenLoading />}>
      <Component />
    </Suspense>
  );
}

/**
 * An App's own page (`/app/…`) wears the App's theme, else its Module's, else
 * Lifeline's (ADR 0143), painted over the Window's.
 */
function AppPage({ appId, moduleId, children }: { appId: string; moduleId?: string; children: ReactNode }) {
  return (
    <PlaceTheme place={{ appId, moduleId }} className="bg-background text-foreground flex min-h-0 min-w-0 flex-1 overflow-hidden">
      {children}
    </PlaceTheme>
  );
}

/** The routes of a hand-written Module layout (the Vault), below its path. */
function FrameRoutes({ frame }: { frame: FrameDef }) {
  return (
    <Routes>
      {frame.home && <Route index element={<Navigate to={frame.home} replace />} />}
      {screensOf(frame.id).map((s) => (
        <Route key={s.id} path={s.path || "/"} element={<AppScreen screen={s} />} />
      ))}
      <Route path="*" element={<Navigate to={frame.home || "."} replace />} />
    </Routes>
  );
}

/** The Module whose layout a frame is — the one whose home is the frame's path. */
function moduleOfFrame(frame: FrameDef): string | undefined {
  return MODULES.find((m) => m.home === frame.path)?.id;
}

/**
 * Every place (ADR 0057): Modules, each in its own layout, and Core's
 * destinations with no chrome of their own. On the desk each Window renders
 * these routes under its own router (ADR 0133); on a phone, the page does. An App screen is shown
 * inside its App's Module; one whose App names no Module is shown bare, reached
 * from the palette. One with a `route` of its own is the place's at that route
 * to show (the Calendar App's Events, in the Calendar's places: ADR 0152).
 */
export function Places() {
  return (
    <Routes>
      <Route path="/" element={<ResumeRedirect />} />
      {frames().map((f) => {
        const moduleId = moduleOfFrame(f);
        const routes = <RouteBoundary><FrameRoutes frame={f} /></RouteBoundary>;
        return (
          <Route
            key={f.id}
            path={`${f.path}/*`}
            element={moduleId ? <ModuleLayout moduleId={moduleId} bare>{routes}</ModuleLayout> : f.sidebar ? <FrameLayout frame={f} bare>{routes}</FrameLayout> : <CorePage>{routes}</CorePage>}
          />
        );
      })}
      <Route path="/vault/journal" element={<LegacyJournalRedirect />} />
      <Route path="/module/:id/*" element={<RouteBoundary><ModulePage /></RouteBoundary>} />
      <Route path={LEGACY_EVENTS_PATH} element={<LegacyEventsRedirect />} />
      {screensOf().filter((s) => !s.route).map((s) => {
        const moduleId = appById(s.appId)?.module;
        const known = moduleId && MODULES.some((m) => m.id === moduleId);
        return (
          <Route
            key={s.id}
            path={`/app/${s.path}`}
            element={
              <AppPage appId={s.appId} moduleId={known ? moduleId : undefined}>
                {known ? <ModuleLayout moduleId={moduleId}><RouteBoundary><AppScreen screen={s} /></RouteBoundary></ModuleLayout> : <CorePage><AppScreen screen={s} /></CorePage>}
              </AppPage>
            }
          />
        );
      })}
      {/* The Calendar's places: its views, Events at /calendar/events and its Settings at /calendar/settings (ADR 0152). */}
      <Route path="/calendar/*" element={<CalendarPage />} />
      <Route path="/week" element={<LegacyTimeRedirect view="week" />} />
      <Route path="/schedule" element={<LegacyTimeRedirect view="schedule" />} />
      <Route path="/map" element={<CorePage><MapPage /></CorePage>} />
      <Route path="/graph" element={<CorePage><GraphPage /></CorePage>} />
      <Route path="/base" element={<CorePage><BasesIndex /></CorePage>} />
      <Route path="/base/:type" element={<CorePage><BasePage /></CorePage>} />
      <Route path="/screens" element={<CorePage><ScreensIndex /></CorePage>} />
      <Route path="/screen/:id" element={<CorePage><UserScreenPage /></CorePage>} />
      {/* PHONE_HUB_PATH, written out so the Guide's route check sees it. */}
      <Route path="/hub" element={<HubPlace />} />
      <Route path="/settings" element={<CorePage><SettingsPage /></CorePage>} />
      <Route path="/settings/macros" element={<CorePage><MacrosPage /></CorePage>} />
      <Route path="/settings/keys" element={<CorePage><KeysPage /></CorePage>} />
      <Route path="/guide/:page?" element={<CorePage><GuidePage /></CorePage>} />
      <Route path={HANDOFF_PATH} element={<CorePage><HandoffPage /></CorePage>} />
      <Route path={HANDOFF_DONE_PATH} element={<CorePage><HandoffSaved /></CorePage>} />
      {/* Legacy Notes URLs (before the frame split, and before the Vault rename). */}
      <Route path="/app/notes" element={<Navigate to="/vault" replace />} />
      <Route path="/app/notes/:id" element={<LegacyNoteRedirect />} />
      <Route path="/notes/*" element={<LegacyVaultRedirect />} />
      {/* Screens that moved into the Vault keep their old /app/ URLs as redirects. */}
      {frames()
        .flatMap((w) => screensOf(w.id))
        .map((s) => (
          <Route key={`redirect-${s.id}`} path={`/app/${s.path}`} element={<Navigate to={screenRoute(s)} replace />} />
        ))}
      {/* Not `/`: the unknown path was just remembered as the last place, and resuming it would loop. */}
      <Route path="*" element={<Navigate to={FALLBACK_PLACE} replace />} />
    </Routes>
  );
}

import { useEffect, useSyncExternalStore, type ComponentProps, type ReactNode } from "react";
import { ThemeScope, type ThemeScheme } from "@lifeline/ui";
import {
  appById,
  LIFELINE_THEME,
  moduleById,
  moduleOfPath,
  MODULES,
  peekOrigin,
  readPeekOpenedIn,
  resolveTheme,
  schemeOf,
  screenRoute,
  screensOf,
  themeById,
  useCurrentWorkspace,
  usePeekedId,
} from "@lifeline/core";

/** Where a theme is chosen for a place (ADR 0143): its Module, and on an App's own page its App. Neither: Lifeline's. */
export interface ThemePlace {
  moduleId?: string;
  appId?: string;
}

/**
 * The place a path stands in, for its theme. An App's own page (`/app/…`)
 * names its App and its Module (none for the Calendar App's); a Module's own
 * pages (Knowledge's, built from an App's parts, among them) name the Module;
 * Core's pages and Surfaces name nothing, so they wear Lifeline's.
 */
export function placeOfPath(pathname: string): ThemePlace {
  const under = (root: string) => pathname === root || pathname.startsWith(root + "/");
  // The longest App route holding the path wins ("/app/ledger/budget" over "/app/ledger"), as in `moduleOfPath`.
  let appId: string | undefined;
  let best = -1;
  for (const s of screensOf()) {
    const full = screenRoute(s);
    const param = full.indexOf("/:");
    const route = param < 0 ? full : full.slice(0, param);
    if (route.startsWith("/app/") && under(route) && route.length > best) {
      best = route.length;
      appId = s.appId;
    }
  }
  if (appId) {
    const m = appById(appId)?.module;
    return m && MODULES.some((x) => x.id === m) ? { moduleId: m, appId } : { appId };
  }
  const moduleId = moduleOfPath(pathname);
  return moduleId ? { moduleId } : {};
}

/** A Window's place: its Module's, when it is a Module's Window; a Surface's is Lifeline's. */
export function windowPlace(target: string): ThemePlace {
  const m = moduleById(target);
  return m ? { moduleId: m.id } : {};
}

const DARK = "(prefers-color-scheme: dark)";

function subscribeDevice(cb: () => void) {
  const mq = window.matchMedia(DARK);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}

/** Whether the device asks for dark; read only when the Workspace follows the device. */
function useDeviceDark(follow: boolean): boolean {
  return useSyncExternalStore(
    follow ? subscribeDevice : noSubscription,
    () => (follow ? window.matchMedia(DARK).matches : true),
    () => true,
  );
}

const noSubscription = () => () => {};

/** The Workspace's light or dark, as worn: `device` follows the device. Dark until it chooses. */
export function useWornScheme(): ThemeScheme {
  return useSchemeOf(useCurrentWorkspace());
}

function useSchemeOf(ws: ReturnType<typeof useCurrentWorkspace>): ThemeScheme {
  const scheme = schemeOf(ws);
  const deviceDark = useDeviceDark(scheme === "device");
  if (scheme === "device") return deviceDark ? "dark" : "light";
  return scheme;
}

/**
 * An area that wears its place's theme (ADR 0143): the Workspace's choice for
 * its App, else its Module, else Lifeline's, in the Workspace's light or dark.
 * Everything below, and every overlay opened from it, takes it. It paints
 * nothing: a page or a Window paints itself (`bg-background text-foreground`).
 */
export function PlaceTheme({ place, ...props }: { place: ThemePlace } & Omit<ComponentProps<typeof ThemeScope>, "theme" | "scheme">) {
  const ws = useCurrentWorkspace();
  const scheme = useSchemeOf(ws);
  return <ThemeScope theme={resolveTheme(ws, place)} scheme={scheme} {...props} />;
}

/** The theme worn where an element stands, by the nearest area carrying one; none for Lifeline's. */
function themeAt(el: Element | null): string | undefined {
  const id = el?.closest("[data-theme]")?.getAttribute("data-theme") ?? undefined;
  return id === LIFELINE_THEME.id ? undefined : id;
}

/**
 * Tell the Peek's store where each Peek is opened (ADR 0143): the theme of
 * the element the last press or key went to, so a Peek opened from a themed
 * Window, or a menu opened from it, wears its theme, and one opened from the
 * Hub or an app-wide part (the command palette) wears Lifeline's.
 */
function useReadPeekOpenedIn() {
  useEffect(() => {
    let last: Element | null = null;
    const note = (e: Event) => {
      last = e.target instanceof Element ? e.target : null;
    };
    const events = ["pointerdown", "keydown", "click"] as const;
    for (const type of events) document.addEventListener(type, note, true);
    const stop = readPeekOpenedIn(() => themeAt(last));
    return () => {
      stop();
      for (const type of events) document.removeEventListener(type, note, true);
    };
  }, []);
}

/**
 * Around the Peek, which is drawn once for the whole app: it wears the theme
 * it was opened in, which its store records, in the Workspace's light or dark.
 */
export function PeekTheme({ children }: { children: ReactNode }) {
  useReadPeekOpenedIn();
  // Read again whenever the Peek opens or moves: its origin is set with it.
  usePeekedId();
  const scheme = useWornScheme();
  return (
    <ThemeScope theme={themeById(peekOrigin().theme) ?? LIFELINE_THEME} scheme={scheme} className="contents">
      {children}
    </ThemeScope>
  );
}

import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useSyncExternalStore, type ComponentProps, type ReactNode } from "react";
import { LIFELINE_THEME_ID, ThemeScope, type ThemeScheme } from "@lifeline/ui";
import {
  appById,
  appOfPath,
  LIFELINE_THEME,
  loadThemeFonts,
  moduleById,
  moduleOfPath,
  setPeekThemeReader,
  resolveTheme,
  schemeOf,
  type Theme,
  type WorkspaceRecord,
  themeById,
  useCurrentWorkspace,
  useCurrentWorkspaceId,
  usePeekOrigin,
} from "@lifeline/core";
import { rememberedScheme, rememberScheme, wearPageScheme } from "./pageScheme";

/** Where a theme is chosen for a place (ADR 0143): its Module, and on an App's own page its App. Neither: Lifeline's. */
export interface ThemePlace {
  moduleId?: string;
  appId?: string;
}

/**
 * The place a path stands in, for its theme. An App's own page (`/app/…`)
 * names its App and its Module, if it has one; a Module's own
 * pages (Knowledge's, built from an App's parts, among them) name the Module;
 * Core's pages and Surfaces name nothing, so they wear Lifeline's: the
 * Calendar's Events place (ADR 0152) among them.
 */
export function placeOfPath(pathname: string): ThemePlace {
  const appId = pathname.startsWith("/app/") ? appOfPath(pathname) : undefined;
  if (appId) {
    const m = appById(appId)?.module;
    return m && moduleById(m) ? { moduleId: m, appId } : { appId };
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

/** What every place reads of the Workspace: the record, and its light or dark as worn. */
interface Worn {
  ws: WorkspaceRecord | undefined;
  scheme: ThemeScheme;
}

/** The current Workspace, read once for every place (`ThemeWorkspaceProvider`); none outside it, so Lifeline's, dark. */
const ThemeWorkspace = createContext<Worn>({ ws: undefined, scheme: "dark" });

/**
 * Reads the current Workspace once, above every place that wears a theme (the
 * app's root), so a Window or a Peek opened later has its choice on its first
 * render instead of wearing Lifeline's for a frame while a query of its own lands.
 *
 * It also wears the Workspace's light or dark on the page itself (#850): the
 * page root's class and the browser's theme colour (`wearPageScheme`), and
 * remembers the choice on the device for the next first paint. While the
 * Workspace loads, the remembered choice stands in for it, the one
 * `public/scheme.js` painted, so nothing flashes dark first.
 */
export function ThemeWorkspaceProvider({ children }: { children: ReactNode }) {
  const id = useCurrentWorkspaceId();
  const ws = useCurrentWorkspace();
  const choice = ws ? schemeOf(ws) : (rememberedScheme(id) ?? "dark");
  const deviceDark = useDeviceDark(choice === "device");
  const scheme: ThemeScheme = choice === "device" ? (deviceDark ? "dark" : "light") : choice;
  useLayoutEffect(() => wearPageScheme(scheme), [scheme]);
  useEffect(() => {
    // Not while a switch to another Workspace is still answered by the last one.
    if (ws && (!id || ws.id === id)) rememberScheme(id, choice);
  }, [ws, id, choice]);
  const worn = useMemo(() => ({ ws, scheme }), [ws, scheme]);
  return <ThemeWorkspace.Provider value={worn}>{children}</ThemeWorkspace.Provider>;
}

/**
 * The page's light or dark as worn: the Workspace's choice, `device` resolved
 * live, the device's remembered one while the Workspace loads, dark when
 * neither. What the page root wears; a themed area may wear dark inside it
 * (a theme with no light version). Dark outside `ThemeWorkspaceProvider`.
 */
function useWorkspaceScheme(): ThemeScheme {
  return useContext(ThemeWorkspace).scheme;
}

/** Load a worn theme's own fonts, the first time any place wears it (`loadThemeFonts` keeps it to once). */
function useThemeFonts(theme: Theme) {
  useEffect(() => {
    void loadThemeFonts(theme);
  }, [theme]);
}

/**
 * An area that wears its place's theme (ADR 0143): the Workspace's choice for
 * its App, else its Module, else Lifeline's, in the Workspace's light or dark.
 * Everything below, and every overlay opened from it, takes it. It paints
 * nothing: a page or a Window paints itself (`bg-background text-foreground`).
 */
export function PlaceTheme({ place, ...props }: { place: ThemePlace } & Omit<ComponentProps<typeof ThemeScope>, "theme" | "scheme">) {
  const { ws, scheme } = useContext(ThemeWorkspace);
  const theme = resolveTheme(ws, place);
  useThemeFonts(theme);
  return <ThemeScope theme={theme} scheme={scheme} {...props} />;
}

/** The theme worn where an element stands, by the nearest area carrying one; none for Lifeline's. */
function themeAt(el: Element | null): string | undefined {
  const id = el?.closest("[data-theme]")?.getAttribute("data-theme") ?? undefined;
  return id === LIFELINE_THEME_ID ? undefined : id;
}

/** The element the last press or key went to, while something here watches for it. */
let pressed: Element | null = null;
const watchers = new Set<() => void>();
const PRESSES = ["pointerdown", "keydown", "click"] as const;

function notePress(e: Event) {
  pressed = e.target instanceof Element ? e.target : null;
  watchers.forEach((changed) => changed());
}

function watchPresses(changed: () => void) {
  if (!watchers.size) for (const type of PRESSES) document.addEventListener(type, notePress, true);
  watchers.add(changed);
  return () => {
    watchers.delete(changed);
    if (watchers.size) return;
    for (const type of PRESSES) document.removeEventListener(type, notePress, true);
    pressed = null;
  };
}

const pressedTheme = () => themeAt(pressed);

/**
 * Tell the Peek's store where each Peek is opened (ADR 0143): the theme of
 * the element the last press or key went to, so a Peek opened from a themed
 * Window, or a menu opened from it, wears its theme, and one opened from the
 * Hub or an app-wide part (the command palette) wears Lifeline's.
 */
function useSetPeekThemeReader() {
  useEffect(() => {
    const unwatch = watchPresses(() => {});
    const stop = setPeekThemeReader(pressedTheme);
    return () => {
      stop();
      unwatch();
    };
  }, []);
}

/**
 * Around what the shell draws once for the whole app and a page opens (the
 * private folder's dialogs, the offer on a link with no page, the Selection
 * menu): it wears the theme of the place last pressed or typed in, which is
 * the one that opens it. Used, it is that place itself, so it keeps its theme.
 */
export function OpenerTheme({ children }: { children: ReactNode }) {
  const scheme = useWorkspaceScheme();
  const id = useSyncExternalStore(watchPresses, pressedTheme, () => undefined);
  const theme = themeById(id) ?? LIFELINE_THEME;
  useThemeFonts(theme);
  return (
    <ThemeScope theme={theme} scheme={scheme} className="contents">
      {children}
    </ThemeScope>
  );
}

/**
 * Around the Peek, which is drawn once for the whole app: it wears the theme
 * it was opened in, which its store records, in the Workspace's light or dark.
 */
export function PeekTheme({ children }: { children: ReactNode }) {
  useSetPeekThemeReader();
  const scheme = useWorkspaceScheme();
  const theme = themeById(usePeekOrigin().theme) ?? LIFELINE_THEME;
  useThemeFonts(theme);
  return (
    <ThemeScope theme={theme} scheme={scheme} className="contents">
      {children}
    </ThemeScope>
  );
}

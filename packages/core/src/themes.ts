/**
 * Themes (ADR 0143): a named set of colours and fonts with a light and a dark
 * version, never layout. Lifeline has one, and a Module or an App may wear its
 * own instead. A theme is registered in code; which one is worn where is the
 * Workspace's choice.
 */

import { currentWorkspace, saveWorkspace, type WorkspaceRecord } from "./workspaces";

/** Token values by the kit's name without the leading `--`: `background`, `font-sans`, `book-page`. */
export type ThemeTokens = Readonly<Record<string, string>>;

export interface Theme {
  id: string;
  name: string;
  /** None until the theme has a light version: then it is worn dark whatever the Workspace's light or dark. */
  light?: ThemeTokens;
  dark: ThemeTokens;
  /**
   * Loads the theme's own fonts, from the app's own files: a dynamic import of
   * its font stylesheet (`() => import("@fontsource-variable/…")`). Called the
   * first time a place wears the theme (`loadThemeFonts`), never before.
   */
  fonts?: () => Promise<unknown>;
}

/** Lifeline's own theme. Its token maps are empty: its values are the kit's CSS. */
export const LIFELINE_THEME: Theme = { id: "lifeline", name: "Lifeline", light: {}, dark: {} };

const registry: Theme[] = [LIFELINE_THEME];

/** Every registered theme, Lifeline's first. */
export const THEMES: readonly Theme[] = registry;

export function themeById(id: string | undefined): Theme | undefined {
  return registry.find((t) => t.id === id);
}

/** Add a theme beyond the list above (a test's, say). Returns its removal. */
export function registerTheme(theme: Theme): () => void {
  if (themeById(theme.id)) throw new Error(`A theme "${theme.id}" is already registered`);
  registry.push(theme);
  return () => {
    const at = registry.indexOf(theme);
    if (at >= 0) registry.splice(at, 1);
  };
}

const fontsLoading = new Map<string, Promise<void>>();

/**
 * Load a theme's own fonts, once: the shell calls it when a place first wears
 * the theme, so a theme nobody wears costs nothing. Fonts that failed to load
 * are tried again the next time; meanwhile its text falls back to the next
 * font its tokens name. Lifeline's theme has none: its font is the kit's.
 */
export function loadThemeFonts(theme: Theme): Promise<void> {
  if (!theme.fonts) return Promise.resolve();
  let loading = fontsLoading.get(theme.id);
  if (!loading) {
    loading = theme.fonts().then(
      () => undefined,
      (err: unknown) => {
        fontsLoading.delete(theme.id);
        console.warn(`The fonts of the theme "${theme.id}" did not load`, err);
      },
    );
    fontsLoading.set(theme.id, loading);
  }
  return loading;
}

export type Scheme = "dark" | "light" | "device";

/** A Workspace's theme choices (`workspaces.appearance`), synced. Every part may be missing. */
export interface Appearance {
  /** Light or dark, apart from which theme is worn; `device` follows the device. */
  scheme?: Scheme;
  /** Theme id by Module id. */
  modules?: Record<string, string>;
  /** Theme id by App id, worn on that App's own pages. */
  apps?: Record<string, string>;
}

/**
 * The theme a place wears: the App's choice, else the Module's, else Lifeline's.
 * Name `appId` only on an App's own pages (`/app/…`): a Module's page built
 * from an App's parts is the Module's. An id that names no registered theme
 * falls through to the next.
 */
export function resolveTheme(ws: WorkspaceRecord | undefined, place: { moduleId?: string; appId?: string }): Theme {
  const chosen = ws?.appearance;
  return (
    themeById(place.appId ? chosen?.apps?.[place.appId] : undefined) ??
    themeById(place.moduleId ? chosen?.modules?.[place.moduleId] : undefined) ??
    LIFELINE_THEME
  );
}

/** The Workspace's light or dark choice: dark until it makes one. */
export function schemeOf(ws: WorkspaceRecord | undefined): Scheme {
  const own = ws?.appearance?.scheme;
  return own === "light" || own === "device" ? own : "dark";
}

async function saveAppearance(change: (own: Appearance) => Appearance): Promise<void> {
  const ws = await currentWorkspace();
  if (!ws) return;
  await saveWorkspace({ ...ws, appearance: change(ws.appearance ?? {}) });
}

function choose(own: Record<string, string> | undefined, id: string, themeId: string | undefined): Record<string, string> {
  const { [id]: _dropped, ...rest } = own ?? {};
  return themeId ? { ...rest, [id]: themeId } : rest;
}

/** The current Workspace's light or dark choice. */
export function saveScheme(scheme: Scheme): Promise<void> {
  return saveAppearance((own) => ({ ...own, scheme }));
}

/** Choose a Module's theme in the current Workspace; none drops the choice, so the Module wears Lifeline's. */
export function saveModuleTheme(moduleId: string, themeId: string | undefined): Promise<void> {
  return saveAppearance((own) => ({ ...own, modules: choose(own.modules, moduleId, themeId) }));
}

/** Choose an App's theme in the current Workspace; none drops the choice, so the App follows its Module. */
export function saveAppTheme(appId: string, themeId: string | undefined): Promise<void> {
  return saveAppearance((own) => ({ ...own, apps: choose(own.apps, appId, themeId) }));
}

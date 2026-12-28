import type { Scheme } from "@lifeline/core";
import type { ThemeScheme } from "@lifeline/ui";

/**
 * The page's own light or dark (#850, ADR 0143): `<html>`'s class, which
 * everything outside a themed area wears (the Hub's index, the Phone bar, the
 * palette, the toasts), and the browser's theme colour.
 *
 * The Workspace's choice is also remembered on this device, per Workspace, only
 * so the first paint is right: `public/scheme.js` reads it before the app
 * loads. Keep the two in step: the key, its values and the colours below.
 */

/**
 * The browser's theme colour in each: dark is today's, light the light page
 * colour. The web manifest (`public/manifest.webmanifest`) holds one value for
 * every Workspace and is read before any, so its colours stay dark: they only
 * paint the installed app's splash. The meta tag, set here, is the live colour.
 */
const THEME_COLOUR: Record<ThemeScheme, string> = { dark: "#18181b", light: "#ffffff" };

/**
 * The device's key for a Workspace's choice. It starts with `lifeline`, so
 * resetting the Demo clears it. A device that never switched Workspace stores
 * no current id ("") and opens the first: it is remembered as `first`.
 */
const keyOf = (workspaceId: string) => `lifeline:scheme:${workspaceId || "first"}`;

const SCHEMES: readonly string[] = ["dark", "light", "device"] satisfies Scheme[];

/** Wear light or dark on the page root and in the browser's theme colour. */
export function wearPageScheme(scheme: ThemeScheme): void {
  const root = document.documentElement.classList;
  root.toggle("light", scheme === "light");
  root.toggle("dark", scheme === "dark");
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", THEME_COLOUR[scheme]);
}

/** The choice this device last saw for a Workspace (its stored current id); none when it never saw one. */
export function rememberedScheme(workspaceId: string): Scheme | undefined {
  try {
    const own = localStorage.getItem(keyOf(workspaceId));
    return own && SCHEMES.includes(own) ? (own as Scheme) : undefined;
  } catch {
    return undefined;
  }
}

/** Remember a Workspace's choice on this device, for the next first paint. */
export function rememberScheme(workspaceId: string, scheme: Scheme): void {
  try {
    localStorage.setItem(keyOf(workspaceId), scheme);
  } catch {
    // Storage refused: the next first paint is dark until the Workspace loads, as before.
  }
}

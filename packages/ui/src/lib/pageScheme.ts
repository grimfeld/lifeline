import { useSyncExternalStore } from "react";
import type { ThemeScheme } from "../components/ui/theme-scope";

function subscribe(changed: () => void) {
  const observer = new MutationObserver(changed);
  observer.observe(document.documentElement, { attributeFilter: ["class"] });
  return () => observer.disconnect();
}

const worn = (): ThemeScheme => (document.documentElement.classList.contains("light") ? "light" : "dark");

/**
 * The page's light or dark, live, for what is drawn outside CSS (the toasts,
 * the Graph's canvas). The page root's class is the source: the app sets it
 * from the Workspace's choice (#850). Dark where the class says nothing. An
 * area inside may wear another (`useThemeScope`).
 */
export function usePageScheme(): ThemeScheme {
  return useSyncExternalStore(subscribe, worn, () => "dark");
}

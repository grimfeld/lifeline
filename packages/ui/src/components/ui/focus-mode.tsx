import { createContext, useContext, useLayoutEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cn } from "../../lib/utils";

/**
 * **Focus mode**: a page that, while it shows something, wants the whole of
 * its Module's room, without the chrome around it (a Practice, #752). The
 * chrome is the Module's, the wish the page's, so they meet here:
 *
 * - the Module's layout wraps what it draws in a `FocusModeScope`, asks
 *   `useFocusMode()` whether to leave its sidebar and tabs out and hide its
 *   page, and places a `FocusModeHost` beside the page;
 * - the page renders `FocusMode` around what wants the room. That is drawn in
 *   the host, while the page around it (its title, its tabs, its `PhoneDock`s)
 *   stays mounted but out of sight, so nothing it holds is lost.
 *
 * The Window and the Phone bar stay: they are not the Module's. Outside any
 * scope, or in one whose chrome places no host, `FocusMode` only draws what it
 * holds, in place, and nothing steps aside.
 */
interface ScopeValue {
  focused: boolean;
  enter: () => () => void;
  host: HTMLElement | null;
  setHost: (el: HTMLElement | null) => void;
  /** Whether the chrome places a `FocusModeHost`: without one there is no room to take over. */
  hosted: boolean;
  addHost: () => () => void;
}

const Scope = createContext<ScopeValue | null>(null);
/** True inside what `FocusMode` holds: its own `PhoneDock`s still show. */
const Inside = createContext(false);

/** Where a Module's chrome and its content meet: one per Module layout, so a Window's focus mode is its own. */
export function FocusModeScope({ children }: { children: ReactNode }) {
  const [count, setCount] = useState(0);
  const [hosts, setHosts] = useState(0);
  const [host, setHost] = useState<HTMLElement | null>(null);
  const [enter] = useState(() => () => {
    setCount((n) => n + 1);
    return () => setCount((n) => n - 1);
  });
  const [addHost] = useState(() => () => {
    setHosts((n) => n + 1);
    return () => setHosts((n) => n - 1);
  });
  const hosted = hosts > 0;
  return <Scope.Provider value={{ focused: hosted && count > 0, enter, host, setHost, hosted, addHost }}>{children}</Scope.Provider>;
}

/** Whether something in this scope is in focus mode: the chrome then leaves itself out and hides the page. */
export function useFocusMode(): boolean {
  return useContext(Scope)?.focused ?? false;
}

/**
 * Whether a control of the page around focus mode should step aside — a
 * `PhoneDock` of the hidden page, which would otherwise still show in the
 * Phone dock. False inside `FocusMode` itself.
 */
export function useHiddenByFocusMode(): boolean {
  const focused = useFocusMode();
  const inside = useContext(Inside);
  return focused && !inside;
}

/** Where focus mode is drawn, in the Module layout beside its page: present only while something is in focus mode. */
export function FocusModeHost({ className }: { className?: string }) {
  const scope = useContext(Scope);
  const addHost = scope?.addHost;
  // Placed whether or not anything is in focus mode, so `FocusMode` knows there is room to take.
  useLayoutEffect(() => addHost?.(), [addHost]);
  if (!scope?.focused) return null;
  return <div ref={scope.setHost} data-slot="focus-mode" className={cn("min-w-0 flex-1 overflow-y-auto", className)} />;
}

/** What holds the whole room while it is shown: drawn in its scope's host, the chrome and the page stepping aside until it unmounts. */
export function FocusMode({ children }: { children: ReactNode }) {
  const scope = useContext(Scope);
  const enter = scope?.enter;
  // Before paint, so the chrome never flashes in around it.
  useLayoutEffect(() => enter?.(), [enter]);
  const held = <Inside.Provider value>{children}</Inside.Provider>;
  if (!scope?.hosted) return held;
  return scope.host ? createPortal(held, scope.host) : null;
}

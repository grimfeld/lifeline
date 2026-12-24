import { liveQuery, type Subscription } from "dexie";
import { useSyncExternalStore } from "react";

/**
 * One Dexie live query shared by every component that reads it: a single
 * subscription, one result array identity per emission. `useLiveQuery` gives
 * each mount its own query and its own array, so anything memoised on the
 * result (the link index) would rebuild once per consumer per change.
 *
 * `restartOn` names a signal the query depends on that Dexie cannot see — the
 * current Workspace lives in memory, not in a table — and re-runs the query
 * whenever it fires. Pass the querier as an `async` function: Dexie keeps its
 * liveQuery zone across native awaits only for an AsyncFunction (see
 * `useWorkspaceScreens`).
 *
 * With nobody reading, the query stops and its value is dropped, and so it is
 * when `restartOn` fires: a reader starts from `initial`, never from a value
 * that was true once (a body since rewritten, a Document since locked in
 * Private or left in another Workspace). `useFresh` tells the two apart:
 * false until the query has answered, so `initial` is not read as "nothing".
 */
export function sharedLiveQuery<T>(
  query: () => Promise<T>,
  initial: T,
  opts?: { restartOn?: (cb: () => void) => unknown },
): { use(): T; useFresh(): boolean; peek(): T } {
  let value = initial;
  let fresh = false;
  let sub: Subscription | null = null;
  const listeners = new Set<() => void>();
  /** Stop the query and forget what it gave. */
  const stop = () => {
    sub?.unsubscribe();
    sub = null;
    value = initial;
    fresh = false;
  };
  const start = () => {
    if (sub) return;
    try {
      sub = liveQuery(query).subscribe({
        next: (v) => {
          value = v;
          fresh = true;
          listeners.forEach((l) => l());
        },
        error: () => {
          // Keep the last value: no newer one is coming.
          fresh = true;
          listeners.forEach((l) => l());
        },
      });
    } catch {
      sub = null; // db not open yet; retry on the next subscribe
    }
  };
  // Listen for restarts on first read, not at creation: these queries are
  // module-level constants, and the signal's own module may still be
  // initialising in an import cycle (workspaces.ts → registry → store.ts).
  let listening = false;
  const subscribe = (l: () => void) => {
    if (!listening && opts?.restartOn) {
      listening = true;
      opts.restartOn(() => {
        if (!sub) return; // nobody is reading; the next subscribe starts fresh
        stop();
        listeners.forEach((l) => l());
        start();
      });
    }
    listeners.add(l);
    start();
    return () => {
      listeners.delete(l);
      // Not at once: a page taking another's place subscribes right after that one
      // has let go, and must find the value it was first drawn with.
      queueMicrotask(() => {
        if (listeners.size === 0) stop();
      });
    };
  };
  return {
    use: () => useSyncExternalStore(subscribe, () => value),
    useFresh: () => useSyncExternalStore(subscribe, () => fresh),
    peek: () => value,
  };
}

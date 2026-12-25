import { useState } from "react";

/*
 * Culture's stage remembers two things on this device, per Workspace (ADR
 * 0140): the one last chosen in its strip, and whether it is folded. Kept in
 * localStorage, never synced: the phone and the desk each open as they were
 * left. A device that never picked a Workspace keeps one memory under
 * "default" until it does, as `/` resuming does.
 */
const key = (workspaceId: string, what: "chosen" | "folded") => `lifeline:culture-stage:${workspaceId || "default"}:${what}`;

function read(k: string): string | null {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
}

function write(k: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(k);
    else localStorage.setItem(k, value);
  } catch {
    /* private mode: the stage forgets on reload */
  }
}

/** The work (or today's artwork) last chosen on the stage in this Workspace, on this device; null when none was. */
export const chosenOnStage = (workspaceId: string): string | null => read(key(workspaceId, "chosen"));

export const rememberChosen = (workspaceId: string, id: string): void => write(key(workspaceId, "chosen"), id);

/** Whether the stage is folded in this Workspace, on this device. */
export const stageFolded = (workspaceId: string): boolean => read(key(workspaceId, "folded")) === "1";

export const rememberFolded = (workspaceId: string, folded: boolean): void => write(key(workspaceId, "folded"), folded ? "1" : null);

/** The stage's choice and fold for this Workspace, read once and written on every change. */
export function useStageMemory(workspaceId: string) {
  const [state, setState] = useState(() => ({ workspaceId, chosenId: chosenOnStage(workspaceId), folded: stageFolded(workspaceId) }));
  // Switching Workspace reads that Workspace's memory.
  const now = state.workspaceId === workspaceId ? state : { workspaceId, chosenId: chosenOnStage(workspaceId), folded: stageFolded(workspaceId) };
  if (now !== state) setState(now);
  return {
    chosenId: now.chosenId,
    folded: now.folded,
    choose(id: string) {
      rememberChosen(workspaceId, id);
      setState({ ...now, chosenId: id });
    },
    fold(folded: boolean) {
      rememberFolded(workspaceId, folded);
      setState({ ...now, folded });
    },
  };
}

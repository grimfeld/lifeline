import { patchDocument } from "@lifeline/core";
import { toast } from "@lifeline/ui";

/**
 * Where a drawn task's list item starts in the body, as the parse that drew
 * its box read it (`MarkdownView`): its line (from 0, the frontmatter's
 * counted) and the column of its marker (from 0).
 */
export interface TaskPlace {
  line: number;
  column: number;
}

/** A box as a tick wrote it: its line (from 0), where its mark sits on it, the line as written, and whether it is ticked now. */
export interface TickedBox {
  line: number;
  mark: number;
  text: string;
  checked: boolean;
}

const MARKER = /[-*+]|\d{1,9}[.)]/y;

/** Where the box's mark sits for the list item at `from`, or -1: its marker, blanks (a line end and quote marks too), then `[`. */
function markAfter(body: string, from: number): number {
  MARKER.lastIndex = from;
  if (!MARKER.exec(body)) return -1;
  let i = MARKER.lastIndex;
  while (i < body.length && " \t\r\n>".includes(body[i]!)) i++;
  return body[i] === "[" && " xX".includes(body[i + 1] ?? "") && body[i + 2] === "]" ? i + 1 : -1;
}

/** The body with the mark at `at` flipped, and the box as it is then. */
function flip(body: string, at: number): { body: string; box: TickedBox } {
  const checked = body[at] === " ";
  const next = body.slice(0, at) + (checked ? "x" : " ") + body.slice(at + 1);
  const start = next.lastIndexOf("\n", at - 1) + 1;
  const end = next.indexOf("\n", at);
  const line = next.slice(0, start).split("\n").length - 1;
  return { body: next, box: { line, mark: at - start, text: next.slice(start, end < 0 ? next.length : end), checked } };
}

/**
 * Ticks or unticks the task whose list item starts at `place`, as reading
 * mode drew it: only its box changes. Null when no task starts there.
 */
export function toggleTaskAt(body: string, place: TaskPlace): { body: string; box: TickedBox } | null {
  const lines = body.split("\n");
  if (place.line < 0 || place.line >= lines.length || place.column < 0 || place.column >= lines[place.line]!.length) return null;
  const start = lines.slice(0, place.line).reduce((n, l) => n + l.length + 1, 0);
  const at = markAfter(body, start + place.column);
  return at < 0 ? null : flip(body, at);
}

/**
 * Flips back the box a tick wrote: on its line if that line still reads as
 * written, else on the one line that does. Null when no line does, or several:
 * the task has gone, changed or been flipped back since, and nothing is written.
 */
export function untickTask(body: string, box: TickedBox): string | null {
  const lines = body.split("\n");
  let line = lines[box.line] === box.text ? box.line : -1;
  if (line < 0) {
    const same = lines.flatMap((l, i) => (l === box.text ? [i] : []));
    if (same.length !== 1) return null;
    line = same[0]!;
  }
  const start = lines.slice(0, line).reduce((n, l) => n + l.length + 1, 0);
  return flip(body, start + box.mark).body;
}

/** A change to a body worked out from the body as it is when written: null writes nothing. */
export type BodyUpdate = (body: string) => string | null;

/** Writes `update` to a stored Document's body, worked out from the body stored at the time of writing. */
export function patchBody(id: string, update: BodyUpdate): Promise<void> {
  return patchDocument(id, (current) => {
    const next = update(typeof current.body === "string" ? current.body : "");
    return next === null ? null : { body: next };
  });
}

/**
 * Ticks the task at `place`, worked out from the body as `write` holds it
 * when it writes, and offers Undo, which flips back the line it wrote, if it
 * is still there (`untickTask`): only that line changes, whatever was written meanwhile.
 */
export async function tickTask(place: TaskPlace, write: (update: BodyUpdate) => void | Promise<void>): Promise<void> {
  let box: TickedBox | null = null;
  await write((body) => {
    const toggled = toggleTaskAt(body, place);
    box = toggled?.box ?? null;
    return toggled?.body ?? null;
  });
  const ticked = box as TickedBox | null;
  if (!ticked) return;
  toast.success(ticked.checked ? "Task ticked" : "Task unticked", {
    action: { label: "Undo", onClick: () => void write((body) => untickTask(body, ticked)) },
  });
}

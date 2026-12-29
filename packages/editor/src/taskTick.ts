import { getDocument, patchDocument } from "@lifeline/core";
import { toast } from "@lifeline/ui";

/**
 * Where a drawn task's list item starts in the body, as the parse that drew
 * its box read it (`MarkdownView`): its line (from 0, the frontmatter's
 * counted, a `\r\n`, lone `\r` or `\n` ending each) and the column of its
 * marker (from 0, past a leading byte order mark).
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

/** A line end as the parser counts one: `\r\n`, a lone `\r` or `\n`. */
const LINE_END = /\r\n|\r|\n/g;

/** Where each line of `body` starts (from 0), its lines ended as the parser ends them. */
function lineStarts(body: string): number[] {
  const starts = [0];
  for (const m of body.matchAll(LINE_END)) starts.push(m.index + m[0].length);
  return starts;
}

/** The body with the mark at `at` flipped, and the box as it is then. */
function flip(body: string, at: number): { body: string; box: TickedBox } {
  const checked = body[at] === " ";
  const next = body.slice(0, at) + (checked ? "x" : " ") + body.slice(at + 1);
  const starts = lineStarts(next);
  let line = starts.length - 1;
  while (starts[line]! > at) line--;
  const start = starts[line]!;
  const end = next.slice(start).search(/\r|\n/);
  return { body: next, box: { line, mark: at - start, text: next.slice(start, end < 0 ? next.length : start + end), checked } };
}

/**
 * Ticks or unticks the task whose list item starts at `place`, as reading
 * mode drew it: only its box changes. Null when no task starts there.
 */
export function toggleTaskAt(body: string, place: TaskPlace): { body: string; box: TickedBox } | null {
  const lines = body.split(LINE_END);
  const starts = lineStarts(body);
  // The parser drops a leading byte order mark before it counts columns.
  const bom = place.line === 0 && body.startsWith("\uFEFF") ? 1 : 0;
  if (place.line < 0 || place.line >= lines.length || place.column < 0 || bom + place.column >= lines[place.line]!.length) return null;
  const at = markAfter(body, starts[place.line]! + bom + place.column);
  return at < 0 ? null : flip(body, at);
}

/**
 * Flips back the box a tick wrote: on its line if that line still reads as
 * written, else on the one line that does. Null when no line does, or several:
 * the task has gone, changed or been flipped back since, and nothing is written.
 */
export function untickTask(body: string, box: TickedBox): string | null {
  const lines = body.split(LINE_END);
  let line = lines[box.line] === box.text ? box.line : -1;
  if (line < 0) {
    const same = lines.flatMap((l, i) => (l === box.text ? [i] : []));
    if (same.length !== 1) return null;
    line = same[0]!;
  }
  return flip(body, lineStarts(body)[line]! + box.mark).body;
}

/** A change to a body worked out from the body as it is when written: null writes nothing. */
export type BodyUpdate = (body: string) => string | null;

/**
 * Writes `update` to a stored Document's body, worked out from the body stored at the time of writing.
 * A Document it cannot read (locked in Private since, or gone) is left as it is, and it rejects to say so (ADR 0038).
 */
export async function patchBody(id: string, update: BodyUpdate): Promise<void> {
  if (!(await getDocument(id))) throw new Error("that page can’t be read here now");
  await patchDocument(id, (current) => {
    const next = update(typeof current.body === "string" ? current.body : "");
    return next === null ? null : { body: next };
  });
}

const reason = (err: unknown) => (err instanceof Error ? err.message : String(err));

/**
 * Ticks the task at `place`, worked out from the body as `write` holds it
 * when it writes, and offers Undo, which flips back the line it wrote, if it
 * is still there (`untickTask`): only that line changes, whatever was written meanwhile.
 * A write that fails (it rejects) says so here, once, and a failed tick offers no Undo.
 */
export async function tickTask(place: TaskPlace, write: (update: BodyUpdate) => void | Promise<void>): Promise<void> {
  let box: TickedBox | null = null;
  try {
    await write((body) => {
      const toggled = toggleTaskAt(body, place);
      box = toggled?.box ?? null;
      return toggled?.body ?? null;
    });
  } catch (err) {
    toast.error("Couldn’t tick that task", { description: reason(err) });
    return;
  }
  const ticked = box as TickedBox | null;
  if (!ticked) return;
  const undo = async () => {
    try {
      await write((body) => untickTask(body, ticked));
    } catch (err) {
      toast.error("Couldn’t undo that tick", { description: reason(err) });
    }
  };
  toast.success(ticked.checked ? "Task ticked" : "Task unticked", { action: { label: "Undo", onClick: () => void undo() } });
}

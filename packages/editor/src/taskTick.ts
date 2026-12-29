import { getDocument, patchDocument } from "@lifeline/core";
import { toast } from "@lifeline/ui";

/**
 * A task's box in a body: the line it is on (from 0, the frontmatter's counted,
 * a `\r\n`, lone `\r` or `\n` ending each), where its mark sits on that line, and
 * the line itself as it was drawn or written. The line is looked at again before
 * anything changes, so a tick lands on that task or nowhere.
 */
export interface TaskPlace {
  line: number;
  mark: number;
  text: string;
}

/** A box as a tick wrote it, and whether it is ticked now. */
interface TickedBox extends TaskPlace {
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

/** Where each line of `body` starts, its lines ended as the parser ends them. */
export function lineStarts(body: string): number[] {
  const starts = [0];
  for (const m of body.matchAll(LINE_END)) starts.push(m.index + m[0].length);
  return starts;
}

/**
 * The box of the task whose list item starts at `line` and `column` of `body` (both from 0),
 * as the parse that drew it read them. Null when no task starts there.
 */
export function taskAt(body: string, line: number, column: number): TaskPlace | null {
  const starts = lineStarts(body);
  if (line < 0 || line >= starts.length || column < 0) return null;
  // The parser drops a byte order mark ahead of the text it draws, before it counts columns: a task starts on no other line that has one.
  const from = starts[line]! + (body[starts[line]!] === "\uFEFF" ? 1 : 0) + column;
  if (from >= (starts[line + 1] ?? body.length)) return null;
  const at = markAfter(body, from);
  if (at < 0) return null;
  // The box may sit on a line under its marker's.
  let on = line;
  while (on + 1 < starts.length && starts[on + 1]! <= at) on++;
  return { line: on, mark: at - starts[on]!, text: body.split(LINE_END)[on]! };
}

/** A line without what its box says: what a task is known by, ticked or not. */
const unmarked = (text: string, mark: number) => text.slice(0, mark) + text.slice(mark + 1);

/**
 * Ticks or unticks the task at `place`: only its box changes. On its line if that still reads
 * as it did, ticked or not, else on the one line that does. Null when no line does, or several:
 * the task has gone or changed since, and no other is ticked in its place.
 */
export function toggleTaskAt(body: string, place: TaskPlace): { body: string; box: TickedBox } | null {
  const { mark } = place;
  const lines = body.split(LINE_END);
  const reads = (text: string | undefined) => !!text?.[mark] && " xX".includes(text[mark]) && unmarked(text, mark) === unmarked(place.text, mark);
  let line = place.line;
  if (!reads(lines[line])) {
    const same = lines.flatMap((text, i) => (reads(text) ? [i] : []));
    if (same.length !== 1) return null;
    line = same[0]!;
  }
  const checked = lines[line]![mark] === " ";
  const put = (text: string, at: number) => text.slice(0, at) + (checked ? "x" : " ") + text.slice(at + 1);
  return { body: put(body, lineStarts(body)[line]! + mark), box: { line, mark, text: put(lines[line]!, mark), checked } };
}

/** Flips back the box a tick wrote (`toggleTaskAt`), or null when it has gone, changed or been flipped back since. */
export function untickTask(body: string, box: TickedBox): string | null {
  const back = toggleTaskAt(body, box);
  return back && back.box.checked !== box.checked ? back.body : null;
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

/** The last tick's message. */
let shown: string | number | undefined;

/**
 * Ticks the task at `place`, worked out from the body as `write` holds it
 * when it writes, and offers Undo, which flips back the line it wrote, if it
 * is still there (`untickTask`): only that line changes, whatever was written meanwhile.
 * A write that fails (it rejects) says so here, once, and a failed tick offers no Undo; so does an Undo whose task is no longer there as it was ticked.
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
    let found = true;
    try {
      await write((body) => {
        const back = untickTask(body, ticked);
        found = back !== null;
        return back;
      });
      if (!found) toast.error("Couldn’t undo that tick", { description: "That task has changed since." });
    } catch (err) {
      toast.error("Couldn’t undo that tick", { description: reason(err) });
    }
  };
  // One message at a time: on a phone, those of a list ticked fast would cover the boxes still to tick.
  if (shown !== undefined) toast.dismiss(shown);
  shown = toast.success(ticked.checked ? "Task ticked" : "Task unticked", { action: { label: "Undo", onClick: () => void undo() } });
}

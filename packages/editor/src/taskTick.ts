import { splitFrontmatter } from "@lifeline/core";
import { toast } from "@lifeline/ui";

/** A line's quote marks (`> `, `>> `…), then a list item's marker, then its box, then some text. */
const TASK = /^((?:[ \t]*>[ \t]?)*[ \t]*(?:[-*+]|\d{1,9}[.)])[ \t]+\[)([ xX])(\][ \t]+\S)/;
const QUOTES = /^(?:[ \t]*>[ \t]?)*/;
const FENCE = /^[ \t]{0,3}(`{3,}|~{3,})/;

/**
 * Ticks or unticks the `n`-th task (from 0) of a body as reading mode draws
 * them: a task in a quote counts, one in a code fence or the frontmatter does
 * not. Only that line changes. Null when the body has no such task.
 */
export function toggleTaskAt(body: string, n: number): { body: string; checked: boolean } | null {
  const { raw } = splitFrontmatter(body);
  const lines = body.slice(raw.length).split("\n");
  let fence: string | null = null;
  let seen = 0;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    const inner = line.slice(QUOTES.exec(line)![0].length);
    const mark = FENCE.exec(inner)?.[1];
    if (fence) {
      // A fence closes with at least as many of the same mark.
      if (mark && mark[0] === fence[0] && mark.length >= fence.length && !inner.trim().slice(mark.length)) fence = null;
      continue;
    }
    if (mark) {
      fence = mark;
      continue;
    }
    const task = TASK.exec(line);
    if (!task || seen++ !== n) continue;
    const checked = task[2] === " ";
    lines[i] = task[1] + (checked ? "x" : " ") + line.slice(task[1]!.length + 1);
    return { body: raw + lines.join("\n"), checked };
  }
  return null;
}

/**
 * Ticks the `n`-th task of the body `read` gives, writes it, and offers Undo,
 * which flips that task back in the body as it stands by then: only that line
 * changes, whatever was written meanwhile.
 */
export function tickTask(n: number, read: () => string, write: (body: string) => void): void {
  const done = toggleTaskAt(read(), n);
  if (!done) return;
  write(done.body);
  toast.success(done.checked ? "Task ticked" : "Task unticked", {
    action: {
      label: "Undo",
      onClick: () => {
        const back = toggleTaskAt(read(), n);
        if (back && back.checked !== done.checked) write(back.body);
      },
    },
  });
}

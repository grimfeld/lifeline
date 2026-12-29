import { createContext, useContext, useMemo, useRef } from "react";
import ReactMarkdown, { defaultUrlTransform, type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { Checkbox, cn } from "@lifeline/ui";
import { extractBlocks, parseBlockOptions, splitFrontmatter, todayStr, type LinkIndex } from "@lifeline/core";
import { DaylogBlock } from "./DaylogBlock";
import { useOpenLinkRef } from "./openDocument";
import { lineStarts, taskAt, type TaskPlace } from "./taskTick";
import { AttachmentImage } from "./AttachmentImage";
import { RemoteImage } from "./RemoteImage";
import { wikify } from "./wikify";
import { daylogApps, isOwnDaylog } from "./ownDaylog";
import "./editor.css";

/**
 * Reading mode: renders a Document's markdown with wikilinks resolved through
 * the link index (Document → its route, unresolved → dimmed) and followed as
 * the editor follows them (`useOpenLinkRef`: a name with no page offers what
 * to make of it, #907), with `daylog`
 * fences rendered live. A leading frontmatter block is not shown.
 */
/**
 * `origin` names the Document the body belongs to, so a selection in it can be handed off with that Document as its origin (ADR 0073).
 * `hideOwnDaylog` leaves out the plain daylog block of `docDate`, which a Day's page draws itself (ADR 0144).
 * `onToggleTask` makes a task's box tickable, handed its place in `body` (`toggleTaskAt`): the parse that drew the box names its line. Without it the boxes are drawn and nothing more (a page not written here).
 */
export function MarkdownView({ body, index, docDate, hideOwnDaylog, className, compact, origin, onToggleTask }: { body: string; index: LinkIndex; docDate?: string | null; hideOwnDaylog?: boolean; className?: string; compact?: boolean; origin?: string; onToggleTask?: (at: TaskPlace) => void }) {
  // A link is followed as the editor follows one: a name the index has not heard of yet is looked up in the store, its lock too, before anything is offered.
  const openRef = useOpenLinkRef(index);
  const { content, raw } = useMemo(() => splitFrontmatter(body), [body]);
  // The lines the frontmatter takes, ahead of the drawn text's first: `prepared` keeps every line of `content` where it was.
  const skipped = lineStarts(raw).length - 1;
  // Turn [[Name|alias]] into markdown links with a wikilink: scheme so ReactMarkdown keeps them as <a>.
  const prepared = useMemo(() => {
    const blocks = extractBlocks(content);
    let out = "";
    let pos = 0;
    for (const b of blocks) {
      out += wikify(content.slice(pos, b.from));
      out += content.slice(b.from, b.to);
      pos = b.to;
    }
    out += wikify(content.slice(pos));
    return out;
  }, [content]);

  /** Hands on the task whose list item the parse found at this line and column. Were the drawn text ever a line short, or over, it would name another task: nothing is handed on then. */
  const toggleFrom = (line: number, column: number) => {
    const at = lineStarts(prepared).length === lineStarts(content).length ? taskAt(body, line + skipped, column) : null;
    if (at) onToggleTask?.(at);
  };

  // The renderers read the live props through a ref, so the map itself never
  // changes: a fresh map each render gave ReactMarkdown new component types,
  // and every image and daylog in the note remounted (and refetched) on any
  // re-render. Whatever the ref holds is read when they render.
  const live = useRef({ index, openRef, docDate, hideOwnDaylog, toggle: onToggleTask && toggleFrom });
  live.current = { index, openRef, docDate, hideOwnDaylog, toggle: onToggleTask && toggleFrom };
  const components = useMemo<Components>(
    () => ({
      img: ({ src, alt }) => {
        const s = typeof src === "string" ? src : "";
        if (s.startsWith("attachment:")) return <AttachmentImage name={decodeURIComponent(s.slice("attachment:".length))} />;
        return <RemoteImage src={s} alt={alt} />;
      },
      a: ({ href, children }) => {
        if (href?.startsWith("wikilink:")) {
          const name = decodeURIComponent(href.slice("wikilink:".length));
          const ref = live.current.index.resolve(name);
          const cls = ref.kind === "unresolved" ? "wikilink wikilink-unresolved" : ref.kind === "locked" ? "wikilink wikilink-locked" : "wikilink";
          return (
            <a
              href="#"
              className={cls}
              title={ref.kind === "locked" ? "In Private — unlock to open" : undefined}
              onClick={(e) => {
                e.preventDefault();
                live.current.openRef(ref, name);
              }}
            >
              {children}
            </a>
          );
        }
        return (
          <a href={href} target="_blank" rel="noreferrer">
            {children}
          </a>
        );
      },
      code: ({ className: cls, children, ...rest }) => {
        const lang = /language-(\w+)/.exec(cls ?? "")?.[1];
        if (lang === "daylog") {
          const text = String(children);
          if (live.current.hideOwnDaylog && isOwnDaylog(text, live.current.docDate)) return null;
          const opts = parseBlockOptions(text);
          return <DaylogBlock date={opts.date || live.current.docDate || todayStr()} apps={daylogApps(opts)} compact />;
        }
        return (
          <code className={cls} {...rest}>
            {children}
          </code>
        );
      },
      pre: ({ children }) => <>{children}</>,
      // A task's item tells its box what it says, the box's name, and where it starts in the drawn text, the task a tick changes.
      // A tickable one makes room for its box's touch area (`data-tickable`, editor.css).
      li: ({ node, children, ...rest }) => {
        const start = node?.position?.start;
        if (!start || !/\btask-list-item\b/.test(String(rest.className ?? ""))) return <li {...rest}>{children}</li>;
        const task = { label: textOf(node).replace(/\s+/g, " ").trim(), line: start.line - 1, column: start.column - 1 };
        return (
          <TaskOf.Provider value={task}>
            <li {...rest} data-tickable={live.current.toggle ? "" : undefined}>
              {children}
            </li>
          </TaskOf.Provider>
        );
      },
      input: ({ node: _node, ...props }) => (props.type === "checkbox" && live.current.toggle ? <TaskBox checked={!!props.checked} onToggle={(line, column) => live.current.toggle?.(line, column)} /> : <input {...props} />),
    }),
    [],
  );

  return (
    <div className={cn("prose-note", compact && "prose-note-compact", className)} data-origin={origin}>
      <ReactMarkdown
        remarkPlugins={REMARK_PLUGINS}
        urlTransform={urlTransform}
        components={components}
      >
        {prepared}
      </ReactMarkdown>
    </div>
  );
}

/** The task a box belongs to: what it says, and where its list item starts in the drawn text (from 0). */
const TaskOf = createContext<{ label: string; line: number; column: number } | null>(null);

/** The text of a list item, without the lists nested in it (their tasks are named by their own). */
function textOf(node: unknown): string {
  const n = node as { type?: string; tagName?: string; value?: string; children?: unknown[] } | undefined;
  if (!n || n.tagName === "ul" || n.tagName === "ol") return "";
  return n.type === "text" ? (n.value ?? "") : (n.children ?? []).map(textOf).join("");
}

/** A task's box, ticked while reading: it hands on where its task starts. 44px to touch in a narrow box. */
function TaskBox({ checked, onToggle }: { checked: boolean; onToggle: (line: number, column: number) => void }) {
  const task = useContext(TaskOf);
  if (!task) return <input type="checkbox" checked={checked} disabled readOnly />;
  return (
    <Checkbox
      data-task=""
      className="mr-1.5 inline-flex align-middle cq-max-md:after:-inset-3.5"
      checked={checked}
      aria-label={task.label || "Task"}
      // Ticking twice fast is not a double click on the page (which starts writing).
      onDoubleClick={(e) => e.stopPropagation()}
      onClick={() => onToggle(task.line, task.column)}
    />
  );
}

const REMARK_PLUGINS = [remarkGfm];
/** The default transform blanks every scheme it does not know — our own two included. */
const urlTransform = (url: string) => (url.startsWith("wikilink:") || url.startsWith("attachment:") ? url : defaultUrlTransform(url));

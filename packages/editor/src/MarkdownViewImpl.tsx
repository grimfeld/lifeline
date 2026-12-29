import { createContext, useContext, useMemo, useRef } from "react";
import ReactMarkdown, { defaultUrlTransform, type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { Checkbox, cn } from "@lifeline/ui";
import { extractBlocks, openPrivateDialog, parseBlockOptions, splitFrontmatter, todayStr, type LinkIndex } from "@lifeline/core";
import { DaylogBlock } from "./DaylogBlock";
import { useOpenDocument } from "./openDocument";
import { offerLink } from "./linkOffer";
import { AttachmentImage } from "./AttachmentImage";
import { RemoteImage } from "./RemoteImage";
import { wikify } from "./wikify";
import { daylogApps, isOwnDaylog } from "./ownDaylog";
import "./editor.css";

/**
 * Reading mode: renders a Document's markdown with wikilinks resolved through
 * the link index (Document → its route, unresolved → dimmed, and clicked it
 * offers what to make of it, #907) and `daylog`
 * fences rendered live. A leading frontmatter block is not shown.
 */
/**
 * `origin` names the Document the body belongs to, so a selection in it can be handed off with that Document as its origin (ADR 0073).
 * `hideOwnDaylog` leaves out the plain daylog block of `docDate`, which a Day's page draws itself (ADR 0144).
 * `onToggleTask` makes a task's box tickable, handed the task's place among them (`toggleTaskAt`); without it the boxes are drawn and nothing more (a page not written here).
 */
export function MarkdownView({ body, index, docDate, hideOwnDaylog, className, compact, origin, onToggleTask }: { body: string; index: LinkIndex; docDate?: string | null; hideOwnDaylog?: boolean; className?: string; compact?: boolean; origin?: string; onToggleTask?: (n: number) => void }) {
  const openDoc = useOpenDocument();
  const { content } = useMemo(() => splitFrontmatter(body), [body]);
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

  // The renderers read the live props through a ref, so the map itself never
  // changes: a fresh map each render gave ReactMarkdown new component types,
  // and every image and daylog in the note remounted (and refetched) on any
  // re-render. Whatever the ref holds is read when they render.
  const live = useRef({ index, openDoc, docDate, hideOwnDaylog, onToggleTask });
  live.current = { index, openDoc, docDate, hideOwnDaylog, onToggleTask };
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
          const { index, openDoc } = live.current;
          const ref = index.resolve(name);
          const cls = ref.kind === "unresolved" ? "wikilink wikilink-unresolved" : ref.kind === "locked" ? "wikilink wikilink-locked" : "wikilink";
          return (
            <a
              href="#"
              className={cls}
              title={ref.kind === "locked" ? "In Private — unlock to open" : undefined}
              onClick={(e) => {
                e.preventDefault();
                if (ref.kind === "doc") {
                  const d = index.byId.get(ref.id);
                  if (d) openDoc(d);
                } else if (ref.kind === "locked") openPrivateDialog("unlock");
                else offerLink(name);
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
      // A task's item tells its box what it says, the box's name.
      li: ({ node, children, ...rest }) => {
        const li = <li {...rest}>{children}</li>;
        return /\btask-list-item\b/.test(String(rest.className ?? "")) ? <TaskText.Provider value={textOf(node).replace(/\s+/g, " ").trim()}>{li}</TaskText.Provider> : li;
      },
      input: ({ node: _node, ...props }) => (props.type === "checkbox" && live.current.onToggleTask ? <TaskBox checked={!!props.checked} onToggle={(n) => live.current.onToggleTask?.(n)} /> : <input {...props} />),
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

const TaskText = createContext("");

/** The text of a list item, without the lists nested in it (their tasks are named by their own). */
function textOf(node: unknown): string {
  const n = node as { type?: string; tagName?: string; value?: string; children?: unknown[] } | undefined;
  if (!n || n.tagName === "ul" || n.tagName === "ol") return "";
  return n.type === "text" ? (n.value ?? "") : (n.children ?? []).map(textOf).join("");
}

/** A task's box, ticked while reading: its place among the page's boxes is the task's (`toggleTaskAt`). 44px to touch in a narrow box. */
function TaskBox({ checked, onToggle }: { checked: boolean; onToggle: (n: number) => void }) {
  const label = useContext(TaskText);
  return (
    <Checkbox
      data-task=""
      className="mr-1.5 inline-flex align-middle cq-max-md:after:-inset-3.5"
      checked={checked}
      aria-label={label || "Task"}
      // Ticking twice fast is not a double click on the page (which starts writing).
      onDoubleClick={(e) => e.stopPropagation()}
      onClick={(e) => {
        const page = e.currentTarget.closest(".prose-note");
        const n = page ? [...page.querySelectorAll("[data-task]")].indexOf(e.currentTarget) : -1;
        if (n >= 0) onToggle(n);
      }}
    />
  );
}

const REMARK_PLUGINS = [remarkGfm];
/** The default transform blanks every scheme it does not know — our own two included. */
const urlTransform = (url: string) => (url.startsWith("wikilink:") || url.startsWith("attachment:") ? url : defaultUrlTransform(url));

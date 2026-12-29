import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { usePhoneNavHeight } from "@lifeline/core";
import { Button, cn, ThemeScopeSlot, Tip, useNarrow } from "@lifeline/ui";
import { EditorView, keymap, type Command } from "@codemirror/view";
import { cursorCharLeft, cursorCharRight, indentLess, indentMore, redo, undo } from "@codemirror/commands";
import {
  Bold,
  ChevronLeft,
  ChevronRight,
  Code,
  Hash,
  Heading,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListIndentDecrease,
  ListIndentIncrease,
  ListTodo,
  Redo2,
  Strikethrough,
  TextQuote,
  Undo2,
  type LucideIcon,
} from "lucide-react";
import { cycleHeading, insertText, insertWikilink, toggleBullet, toggleQuote, toggleTask, wrapWith } from "./mdCommands";
import { pickImage } from "./attachmentCommands";

type Key = { label: string; icon: LucideIcon; run: Command; phoneOnly?: boolean };

/**
 * Leftmost is nearest the thumb, so the two things a phone genuinely cannot do
 * otherwise lead: placing the caret by a character, and linking. The markdown
 * marks follow in the order they get used; undo/redo close the row.
 */
const KEYS: Key[] = [
  // A desk has arrow keys and a pointer: these two are the phone's alone.
  { label: "Left", icon: ChevronLeft, run: cursorCharLeft, phoneOnly: true },
  { label: "Right", icon: ChevronRight, run: cursorCharRight, phoneOnly: true },
  { label: "Link a note", icon: Link2, run: insertWikilink },
  { label: "Image", icon: ImagePlus, run: pickImage },
  { label: "Tag", icon: Hash, run: insertText("#") },
  { label: "Heading", icon: Heading, run: cycleHeading },
  { label: "Bold", icon: Bold, run: wrapWith("**") },
  { label: "Italic", icon: Italic, run: wrapWith("*") },
  { label: "Strikethrough", icon: Strikethrough, run: wrapWith("~~") },
  { label: "Code", icon: Code, run: wrapWith("`") },
  { label: "Bullet", icon: List, run: toggleBullet },
  { label: "Task", icon: ListTodo, run: toggleTask },
  { label: "Quote", icon: TextQuote, run: toggleQuote },
  { label: "Outdent", icon: ListIndentDecrease, run: indentLess },
  { label: "Indent", icon: ListIndentIncrease, run: indentMore },
  { label: "Undo", icon: Undo2, run: undo },
  { label: "Redo", icon: Redo2, run: redo },
];

/** The bar's height (`min-h-12`), in px — the editor keeps this much scroll margin below the caret. */
export const ACCESSORY_BAR_HEIGHT = 48;

/**
 * Ends writing: the text lets go of the caret, so the row goes, the chrome comes
 * back and a phone's keyboard closes. What **Done** and Esc both do.
 */
export const endWriting: Command = (view) => {
  view.contentDOM.blur();
  return true;
};

/**
 * Esc ends writing. Added after the editor's other keymaps, so what already
 * answers Esc keeps it: an open `[[` completion closes, several carets become one.
 */
export const endWritingKeymap = keymap.of([{ key: "Escape", run: endWriting }]);

/** Where the row sits: above a phone's keyboard, or at the foot of the page at the desk. */
type Place = { place?: "dock"; inset: number } | { place: "page"; inset?: never };

/**
 * The strip of markdown actions shown while the editor's text has the caret
 * (ADR 0021 amendment), with **Done** at its end.
 *
 * On a phone (`place: "dock"`) it rides above the keyboard, portalled to `body`:
 * a `fixed` element is trapped by any transformed ancestor, and the editor sits
 * inside sheets. `inset` is where the keyboard's top edge is — see
 * `useKeyboardInset`. It is 0 on Chromium, where `interactive-widget=resizes-content`
 * has already ended the layout viewport at the keyboard, and that is the same right
 * answer. The bar stacks on the phone nav rather than over it: two rows, keyboard
 * then nav then bar, so Menu/Home/Journal/Capture stay tappable while writing.
 *
 * At the desk (`place: "page"`) it is drawn in the page, in flow below the text,
 * so the editor's box ends above it and it never covers the line being written.
 * It drops Left and Right, which a keyboard already has.
 *
 * It wears its editor's theme (ADR 0143): the area's `ThemeScope` rides along
 * to the body through context, as the kit's overlays do.
 */
export function EditorAccessoryBar({ view, above, ...where }: { view: EditorView; above?: ReactNode } & Place) {
  if (where.place === "page") return <Row view={view} keys={KEYS.filter((k) => !k.phoneOnly)} className="border-t" />;
  return <DockBar view={view} inset={where.inset} above={above} />;
}

/**
 * `above` (the Not saved yet line) rides on the row, in a fixed box of its own:
 * `ACCESSORY_BAR_HEIGHT` above the row's foot, so the toolbar stays the one
 * element the row's theme and place are on.
 */
function DockBar({ view, inset, above }: { view: EditorView; inset: number; above?: ReactNode }) {
  const navHeight = usePhoneNavHeight();
  const bottom = inset + navHeight;
  const safe = bottom > 0 ? "0px" : "env(safe-area-inset-bottom)";
  // Both boxes are `pointer-events-auto`: a modal sheet (a Peek writing its body) sets
  // `pointer-events: none` on the body, and these sit there, outside the sheet.
  return createPortal(
    <>
      {above && (
        <ThemeScopeSlot>
          {/* ui-allow: viewport-breakpoint — rides on the writing row above the phone's keyboard: it follows the device, not a container. */}
          <div className="bg-background pointer-events-auto fixed inset-x-0 z-50 md:hidden" style={{ bottom: `calc(${bottom + ACCESSORY_BAR_HEIGHT}px + ${safe})` }}>
            {above}
          </div>
        </ThemeScopeSlot>
      )}
      <ThemeScopeSlot>
        <Row
          view={view}
          keys={KEYS}
          // Opaque: the editor's last line runs underneath it, and the bar is the row
          // that reads while the caret is in the text.
          // ui-allow: viewport-breakpoint — the bar rides above the phone's on-screen keyboard: it follows the device, not a container.
          className="bg-background pointer-events-auto fixed inset-x-0 z-50 border-t md:hidden"
          // The safe area is the nav's to pad (or the keyboard's to cover); the bar
          // only owes it when it is the thing sitting on the screen's bottom edge.
          style={{ bottom, paddingBottom: bottom > 0 ? undefined : "env(safe-area-inset-bottom)" }}
        />
      </ThemeScopeSlot>
    </>,
    document.body,
  );
}

/**
 * A tap anywhere on the row must not take focus: a blur closes the keyboard and drops
 * the selection the keys act on (and would end writing, taking the row with it).
 */
const keepFocus = {
  // Both events — Safari still synthesises the mouse one from the touch.
  onPointerDown: (e: React.PointerEvent) => e.preventDefault(),
  onMouseDown: (e: React.MouseEvent) => e.preventDefault(),
};

/** Props beyond `view` and `keys` land on the toolbar: `ThemeScopeSlot` puts the theme there. */
function Row({ view, keys, className, ...rest }: { view: EditorView; keys: Key[] } & React.ComponentProps<"div">) {
  // Thumb-sized in a narrow container (a phone, or a narrow Window at the desk).
  const narrow = useNarrow();
  return (
    <div {...rest} {...keepFocus} className={cn("flex min-h-12 min-w-0 shrink-0 items-center gap-1", className)} role="toolbar" aria-label="Markdown actions">
      <div className="flex min-w-0 flex-1 gap-0.5 overflow-x-auto px-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {keys.map(({ label, icon: Icon, run }) => (
          <Tip key={label} label={label}>
            {/* ui-allow: control-size — 40 px where it is narrow, a thumb's key in a row of seventeen; the kit has no 40 px icon size. */}
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className={cn("text-muted-foreground active:bg-accent active:text-foreground", narrow && "size-10")}
              onClick={() => {
                run(view);
                view.focus();
              }}
            >
              <Icon className={narrow ? "size-5" : "size-4"} />
            </Button>
          </Tip>
        ))}
      </div>
      {/* At least 44px to touch where it is narrow; ends writing, so the caret goes with it. */}
      <Button type="button" variant="ghost" size={narrow ? "touch" : "sm"} className="mr-1 shrink-0" onClick={() => endWriting(view)}>
        Done
      </Button>
    </div>
  );
}

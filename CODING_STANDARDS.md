# Coding standards

Read at review time. Rules marked **(check)** are also enforced by `scripts/check-ui.mjs`
on the lines a change adds (`pnpm check:ui --all [paths]` lists every violation in the tree instead, counted per rule and area); a reviewer spends attention on the rest. A documented
decision in `docs/adr/` outranks anything here.

## General

- **Neighbours.** New code reads like the code around it: comment density, naming, JSX
  layout (dense one-line props), import shape. The repo runs no formatter — match by eye.
- **Vocabulary.** Identifiers, comments and every string a person sees use the terms in
  `CONTEXT.md`; a term's _Avoid_ list is binding ("an option its Choice doesn't offer",
  never "a choice its options don't offer").
- **A new member reaches everything.** When a union or kind gains a member, every switch,
  guard, message and Guide line on that union accounts for it. A test repeated across files
  becomes one named predicate (`takesDocument`, not `kind === "link" || kind === "links"`).
- **A result speaks its field's words.** A Command's result and refusal read in the words of
  the Field they name: "with" for With, "for" for For, "recommended by" for Recommended by.
- **Reads go through Core's gates.** Outside Core, Documents are read with `getDocument`,
  `documentsOf`, `documentsWhere` or `useDocuments`, which hide the Private folder while
  locked and other Workspaces (ADR 0038, 0048); `documentsOfUngated` is for a check that
  must see past them. `pnpm lint` flags the raw table (`documentsTable`, `DOCUMENTS`,
  `db().documents`, `get`/`all("documents")`); a read that must go around the gates says
  why on the line above, with `// eslint-disable-next-line <the rule> -- <why>`.
- **ADRs.** A diff that contradicts an ADR is a finding, even when the code works: change
  the code, or the ADR in the same change.

## UI

The app is built from `@lifeline/ui` — shadcn/ui components on Tailwind CSS v4 — and the
tokens in `packages/ui/src/styles/globals.css` (ADR 0079). Phone layout is ADR 0064
(§ Layout), long content ADR 0065 (§ Long content).

Kit pieces marked _coming_ are specified but not built yet; until they land, use the
nearest existing pattern and don't hand-roll a new one.

### Components

- **(check)** Import UI from `@lifeline/ui`, never `radix-ui`, `sonner`, `cmdk` directly.
- A control the kit has is used from the kit: `Button`, `Input`, `Select`, `Checkbox`,
  `Textarea`, `Dialog`, `Sheet`, `Popover`, `DropdownMenu`, `Tabs`, `Badge`, `Card`.
  A raw `<button>` is fine for a whole row or tile that acts as one (it gets
  `type="button"`, **(check)**, and a `focus-visible:` style).
- Single-choice switches (segments, status chips, shelf pickers) use `ToggleGroup`
  (`ToggleGroupItem` per choice, named with `aria-label`): it looks like `TabsList` and
  becomes a `Select` on a phone by itself. A media App's Shelf is `ShelfControl` from
  `@lifeline/parts`.
- Search-as-you-type pickers use `Combobox` (`Command` + `Popover`), never a
  hand-rolled `role="listbox"`.
- **(check)** A time of day is `TimeField` (typed, or picked from quarter hours), never
  the browser's `type="time"` input; in a Peek, `CommitField type="time"`. A length of
  time is `LengthPicker`.
- Tooltips use `Tooltip` (`<Tip label>` for an icon Button); `title=` is not a
  tooltip (**(check)** on an icon-size `<Button>` only). It shows on the desk only, never on touch. `Tip` sets its `label` as the Button's
  `aria-label`, so the name is written once and the tooltip shows exactly what a screen
  reader hears. **(check)** No `aria-label` on the element inside a `<Tip label>`.
- When an action removes, disables or closes what holds the keyboard focus, move the focus on
  purpose: to what the action opened or added, else the next item, else the control that opened
  it or the list's heading, never to `<body>`. Kit dialogs return it only to an opener that is
  still on the page. Test it.
- A component copied between apps belongs in `packages/parts`.
- A built-in type's Fields are drawn by one Form component in its App, shared by its add dialog
  (adding) and its Peek or page (editing); no second set of Field controls for the same type
  (ADR 0124).

### Colour

- **(check)** Colour comes from tokens: `text-muted-foreground`, `bg-accent`,
  `text-destructive`, `text-success`, `text-warning` (and `bg-`/`border-` forms,
  `*-foreground` for text on a filled background). No palette classes
  (`text-amber-600`, `bg-emerald-500`), no arbitrary colours (`bg-[#…]`,
  `bg-[var(--chart-…)]`).
- **(check)** A colour a Document chooses is a slot: `bg-slot-blue`, `text-slot-red`…, or
  `colorVar(slot)` when the slot is data.
- Hearts and star ratings take the Marks' tokens (`text-love*`, `text-star*`),
  which keep the red and yellow slots on a Gallery's tile in Lifeline's theme.
- Text on a slot colour is the foreground over a tint (`color-mix(in oklab, <slot> 25%,
  var(--card))`, the slot on a left border), never white on the bare slot: that falls near
  3:1 (WCAG 1.4.3). Every token is text-safe at 4.5:1 on its background.
- White or black text over a cover image is the one palette exception; mark it
  `ui-allow: raw-colour — over a cover image`.
- Light and dark are both real (a Workspace chooses, #850), and telling them apart is the
  tokens' job: every token has a light and a dark value, each passing contrast in its own
  set (`themeTokens.test.ts`). So a status colour is `text-success` / `text-warning` /
  `bg-success`, a heart or a star a Mark's token, never a fixed pair like
  `text-amber-600 dark:text-amber-500`: that pair was only ever judged on dark. `dark:`
  variants only patch something the tokens can't. `dark:` follows the nearest light or
  dark choice, a `ThemeScope`'s included, so a light area inside a dark page takes none
  of them.
- What is set back (done, past, paused) is faded with `faded-60`, never a bare `opacity-60`: it stops
  at the scheme's `--fade-floor`, and turns the `text-muted-foreground` inside it to
  `faded-muted-foreground`, which still reads at 4.5:1 there in light. On a
  colour's tint (a Calendar row or block) muted text is `text-tinted-muted-foreground`, faded or not. A label muted without being
  set back takes no fade in light at all: `text-muted-foreground dark:opacity-60`.
- What is drawn outside CSS (a canvas, a library with its own light or dark) takes the
  nearest `ThemeScope`'s scheme, else the page's (`usePageScheme`, `lib/pageScheme.ts`),
  and redraws when it changes. App-wide parts (toasts) take the page's.
- A control's edge is `border-input` (3:1 in light), an open tick's on a coloured row
  `border-tick-edge`, a divider's `border-border` (a faint
  line); a focus ring is `ring-ring`, whole or at 50%. A new token set, or a theme's,
  proves its pairs with the kit's contrast helper (`packages/ui/src/styles/contrast.ts`).
- An amount of money is set in the amounts' face, whole (spec #953): `font-amount
  whitespace-nowrap` on the element that holds it alone, `<Amount>` for one inside other
  text, `AMOUNT_TICK` on a chart axis that counts money (`moneyAmounts.test.tsx`).

### Themes

A theme (ADR 0143) re-declares the kit's tokens on the `ThemeScope` that wears it, so
whatever draws with a token inside follows it.

- A theme may set, as tokens only: colours (every token of the light and dark sets in
  `globals.css`, slots and charts included), fonts (`font-sans`, `font-heading`,
  `font-mono`; the heading font follows `font-sans` unless named), `radius`, titles'
  weight and sizes (`title-weight`, `card-title-weight` for a Card's or a dialog's, `page-title-*`, `stage-title-*`), the type scale's
  `text-*` tokens, the Marks' colours (`love*`, `star*`), the shading of drawn objects (`paper*`, `deck-*`,
  `book-*`, `plank*`, `poster-*`, `case*`, `record-*`, `handheld*`…), a read Part
  and a plank's button (`part-read*`, `plank-button*`), Money's pad (`pad`, `pad-foreground`, `pad-key`,
  `pad-button`, `pad-button-foreground`, and for what else it holds `pad-muted-foreground`, `pad-input`,
  `pad-ring`, and `pad-choice-ring` for its switch), a count on the current place (`sidebar-accent-muted-foreground`), a report's faint figures
  (`faint-strength`), a deleting button's tint under the pointer (`destructive-fill-hover`), the amounts' face (`font-amount`), the Card's corner apart
  from the radius (`radius-card`), what is ready to take an amount (`ready`, `ready-foreground`), the
  shade behind a dialog (`scrim`), what the charts would fix (`chart-bar-radius`, `chart-dot-ring`,
  `chart-cursor`), the light in a jar (`jar-shine`), the stage's (`stage-layer-strength`,
  `stage-pale-dim`, `stage-control`), a written page's (`page`, `page-surround`,
  `page-foreground`, `page-muted-foreground`, `page-shadow`; links in text and their tint,
  `link`; its body's `font-reading`, `reading-size`, `reading-size-phone`, `reading-size-read`,
  `reading-leading`; a Day's date, `day-title-size`, `day-title-size-narrow`, `day-title-style`),
  a list of places that is a colour of its own (`window-bar`, `places-row`, `places-hover`,
  `places-focus`, `places-focus-share`; rows of one draw with these; `places-scrollbar`, its bar), a Day's Mood colour
  (`mood-tint`, `mood-shade`; with its name on it, `mood-tile` and `mood-name`: `mood-ink`, `mood-deepen`), the
  titles of a page's parts (`part-title-*`, drawn by `title-part`, `title-part-sm`, `title-part-day`) and of a
  page a person names in a field (`doc-title-*`, `review-title-*`), how much of its edge fills a field in dark
  (`control-fill`, `control-fill-hover`, `control-fill-disabled`), how strong a focus ring drawn alone is
  (`focus-share`, `focus-share-danger`) and on the kit's controls (`control-focus-share`), the strength of a shelf tab's count (`count-opacity`)
  and the least opacity of what is faded (`fade-floor`). It never sets layout:
  spacing, widths, breakpoints, positions or which component is used.
- A page written on is `page-sheet` inside `bg-page-surround`, and a link in text is drawn
  with `link` (`text-link`, `var(--link)`), so a theme can make the page paper.
- What a person wrote, read back outside its page (a list's opening words), is `font-reading`; a
  ring that is a row's or a link's only sign of focus is `ring-ring/(--focus-share)`, never `/50`.
- What the shell draws once for the whole app and a page opens (a dialog host, the Selection menu)
  goes inside `OpenerTheme`, so it wears the theme of the page it is opened from.
- A theme with no light version yet leaves out `light`: it is worn dark whatever the
  Workspace's light or dark, its `dark:` variants and overlays included (`ThemeScope`).
  Never copy the dark set into `light` to get there: the class would still say light.
- A theme's own fonts come from the app's own files and load only while it is worn:
  name them in its tokens and give the theme `fonts`, a dynamic import of their
  stylesheet (`fonts: () => import("@fontsource-variable/…")`), never a global import.
- A style that should follow a theme reads the raw token where it is drawn
  (`var(--book-page)`), never a variable derived from it at the page root
  (`--color-book-page`, or `--x: var(--background)` in `:root`): that one is resolved
  once, for the page, and a scope can't reach it.
- A selector for dark or light follows the nearest choice too: use the `dark:` variant,
  never `.dark .x` in plain CSS (the Map's tiles copy the variant's selector, `map.css`).
- No `color-scheme` for dark: it would change today's form controls and scrollbars.

### Type

- **(check)** Sizes come from the scale: `text-2xs` (10px — badges, counts, axis ticks),
  `text-xs`, `text-sm`, `text-base`, `text-lg`, `text-xl`, `text-2xl`; `text-3xl`/`4xl`
  for big display numbers only. No `text-[11px]`.
- **(check)** A page title is `PageHeader`, or `PageTitle` alone where the header row holds
  more than a title and its actions (a way back before it, badges); no `<h1>` outside the kit.
- A page title's and the open stage's title's font, weight and size come from tokens (#849),
  never a written `text-*` size or `font-semibold`: `title-face` (the heading font at `--title-weight`) with `title-page`,
  `title-page-lg` or `title-page-sm` (`PageTitle`'s `size`: default, `lg`, `sm`) or
  `title-stage` (the stage's work: narrow below 768px of container, wide from 1200px). The stage's folded
  and empty titles keep the type scale's `text-lg` and `text-xl`.
- A section heading is sentence case, `text-sm font-medium text-muted-foreground` — no
  uppercase eyebrows.
- Weights: `font-medium` by default, `font-semibold` for titles that aren't a page's or the open stage's; numbers that line up get
  `tabular-nums`. Ellipsis is "…".

### Sizes

- **(check)** Kit controls are sized by their props, never by a `size-*`/`h-*` class:
  Button `size` = `default` `sm` `xs` `lg` `icon` `icon-sm` `icon-xs` `icon-lg`, and
  `touch` (44px) for phone buttons stacked full width, as in the AlertDialog;
  `SelectTrigger size="sm"`; `Input` is `h-8` already, and `size="touch"` (44px) for a field a
  thumb reaches in a narrow container, beside a `touch` Button or ToggleGroup. The check covers every component a
  file imports from `@lifeline/ui` except the layout components a size class may size
  (`KIT_LAYOUT` in `scripts/check-ui.mjs`: `Card*`, `Page*`, `*Content`, headers, footers,
  titles, lists, groups, `Separator`, `Field`, `MapView`…).
- A tap target is at least 24×24 (WCAG 2.5.8): `icon-xs` is the smallest icon Button. A
  smaller mark (a 14px disc) grows its hit area with `relative after:absolute
  after:-inset-1.5`, as `Checkbox` does.
- Icons are `size-3`, `size-3.5` or `size-4` (`size-5` in big tiles); an icon inside a
  `Button` needs no class.
- Spacing stays on the scale (`gap-1` … `gap-6`); arbitrary lengths only for a real
  measurement (a chart, a grid track), with the reason in a comment.

### Icons

- lucide-react only, imported without the `Icon` suffix.
- **(check)** Every icon-only `<Button size="icon…">` has an `aria-label`, or a
  `<Tip label>` around it. A raw icon `<button>` too (not checked).
  `title` alone is not a label.

### Layout

- **(check)** **Content follows its container, not the viewport** (ADR 0133). Content
  shapes itself with the container variants, `cq-md:` and `cq-max-md:` (also `cq-sm:`,
  `cq-lg:`, `cq-xl:`), which measure the nearest `ContentContainer` (the page root today,
  each Window with the Hub) at the breakpoints' widths. Never the viewport's `md:`,
  `max-md:`, `lg:` in content: a Module in a narrow Window on a wide screen must get its
  narrow layout. Tailwind's own `@md:` is another scale; don't use it.
- Content portalled into `<body>` (a dialog, a Sheet, the Peek) uses the same `cq-`
  classes: `<body>` is a `content` container too, so there they measure the viewport.
  Where it must follow its opener's Window, it asks `useNarrow()` (context crosses the
  portal), as `AlertDialog` does.
- Content portalled into `<body>` wears its opener's theme (ADR 0143): the kit's overlays
  wrap their Content in `ThemeScopeSlot`, which puts the nearest `ThemeScope` on it
  (context crosses the portal). A new `createPortal` does the same; outside any scope the
  slot changes nothing.
- The viewport's `md:` is kept only for phone navigation (the Phone bar, the Phone dock
  and what moves into it, `max-md:contents` wrappers). Mark such a line
  `ui-allow: viewport-breakpoint`. `sm:` is only for dialog widths (`sm:max-w-md`).
- **(check)** Two questions, two hooks, both from `@lifeline/ui`. **Is this a phone?**
  `usePhone()`, the device: for navigation only (the Phone bar, the Phone dock's move to
  the bottom, `PhoneFilters`). **Is my container narrow?** `useNarrow()`, below 768px of
  container width: for layout (a split that stacks, an aside that becomes a sheet, a
  select for tabs, thumb-sized buttons). Portalled content asks `useNarrow()` too: it gets
  its opener's container through context. `useIsMobile` is gone.
- A page is `Page`: `mx-auto grid w-full gap-4 p-4 cq-md:p-6`, `width="reading"`
  (max-w-3xl, default) or `"wide"` (max-w-6xl). Its title row is `PageHeader` (title +
  actions), an empty list `EmptyState` (message + optional `action`).
- **(check, padded div/li boxes only)** Boxes are `rounded-lg border`; a Card is `Card`. Hover is `hover:bg-accent`.

On the phone (a phone device, below 768px; on the desk none of this applies, not even in a
narrow Window), every page you touch:

- **Controls sit at the bottom**, in the Phone dock right above the Phone bar: tabs, view
  switches, date paging, search, the main add. Wrap them in `PhoneDock` (renders in place
  on the desk). Titles, quick-add fields, banners and a single item's own header
  (back/edit/delete) stay at the top.
- **One line, as much as possible.** All of a page's `PhoneDock`s share one wrapping line.
  Filters beyond a search go in `PhoneFilters` (a Filters button + bottom sheet).
- **Alone on a line → full width.** Dock items grow to fill their line (icon buttons
  excepted), so pass controls, not wrapper divs; a grouping div gets `max-md:contents`.
- **Selectors, not tabs.** `TabsList` and `ToggleGroup` become a select on a phone by
  themselves in a narrow container (§ Components); any other single-choice switch renders
  a `Select` when `useNarrow()`. **(check)** Two exceptions: the Journal margin's Sheet
  keeps its parts as tabs with `TabsList keepTabs`, marked `ui-allow: keep-tabs` (ADR 0147);
  the general Calendar's places are one row of equal tabs in the Phone dock's module slot
  (ADR 0152).
- `order={1}` for tabs and view switches (nearest the thumb); actions, search and Filters
  at the default 0.

### Long content

A screen is not done until it survives the longest content a person could type (ADR
0065). `shell/e2e/screens.spec.ts` opens every screen at phone (360px) and desktop
(1280px) width over a store seeded with very long titles, fields, folders, tags and
unbroken words, and fails when text spills out of its box, is cut off without an ellipsis,
or makes a box scroll sideways that was not meant to. It runs nightly, not at delivery
(ADR 0129), so run the rows of the screens you touch before pushing; a change to colours
also runs them in light (`SCREENS_LIGHT=1`, which checks text contrast too). How to run it, and the rules for writing a spec (what a wait targets, what to wait for
before a read, what the seed holds): `shell/e2e/README.md`.

- **Narrow is the container's, not the screen's.** A Module can sit in a 320px Window on a
  wide screen, so a layout that only survives long content at the phone width must survive
  it in any narrow container: shape it with `cq-` variants and `useNarrow()`, never the
  viewport (§ Layout).
- **A new screen gets a row in `SCREENS`** (App screen, Module page, Core page, Calendar
  view, detail page with `:id` + `type`). The test "every screen has a row in this file"
  fails until it does. New Document types, Fields, headless Commands and Cards are seeded
  from the registry by themselves, and checked.
- Long words wrap by default (`overflow-wrap: anywhere` on `body`). A label that must stay
  on one line uses `truncate` and its flex parent gets `min-w-0`; a flex row with a label
  and fixed bits (counts, dates, buttons) gives the label `min-w-0 flex-1` and the fixed
  bits `shrink-0`.
- A box meant to scroll sideways (a week grid, a wide table, a tab strip) says so with
  `overflow-x-auto` or `data-scroll-x`.
- Text that overhangs its box on purpose (a heatmap's month label running over empty
  cells) carries `data-layout-ignore` and a comment saying why. Rare.

### Deleting

- **(check)** No `window.confirm`, `prompt` or `alert`.
- Delete at once and offer **Undo** in the toast (`toast.success("Deleted", { action:
  { label: "Undo", onClick } })`) — Documents are soft-deleted, so Undo always works.
- Confirm only what Undo can't bring back — an empty type, a Workspace, something outside
  Lifeline — with one `AlertDialog`: it says what will go, Cancel takes the focus, and the
  `AlertDialogAction` names the action ("Delete type", not "OK"). No two-tap "Really
  delete" buttons.
- A destructive action is `variant="destructive"` (a `DropdownMenuItem` too), not
  `className="text-destructive"` on another variant.

### Dialogs

- Every `DialogContent` has a `DialogDescription` — visible, or `className="sr-only"`.
- Widths: `sm:max-w-md` by default, `sm:max-w-lg` for a wide form, `2xl` and up only for
  a full editor.
- Editors and forms are Dialogs (full screen on a phone already); navigation drawers and
  phone bottom sheets are Sheets; a desk-only floating picker is a Popover with a Sheet on
  the phone.

### Forms and feedback

- A field is `Field` (Label, control, hint, error): `<Field label="Title" error={…}><Input/></Field>`.
- `Field` gives its control a unique id and binds the label to it; pass `id` only when something outside the Field must address the control.
- **(check)** Dates are picked from the kit's calendar, never the browser's (ADR 0087):
  `DatePicker` for a day, `DateTimeField` for a day and time, `DatePickerButton` for an
  icon jump, `CommitField type="date"` in a Peek. No native `type="date"` or
  `datetime-local` input, and no native `type="time"` either: a time is `TimeField`
  (`CommitField type="time"` in a Peek).
- A field's error shows under it, with `aria-invalid` on the control — not in a toast.
  Disabling submit until the form is valid is fine.
- **(check)** Toasts report what an action did: `toast.success` / `toast.error`, with a sentence a
  person understands rather than a raw `Error.message` alone.

### Classes

- **(check)** Compose classes with `cn()`, never a template literal.
- Order inside a class string: colour token first, then layout, then the rest — as the
  code already does.
- `style={{…}}` only for values computed at runtime (a slot from data, a measured width).

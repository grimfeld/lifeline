# House: design handoff

The settled design of the House Module: Home, Chores, Pantry, Shopping list, Calendar, and two modes, One by one and Go shopping. Where this file and `reference.html` disagree, this file wins. Where a spec and this file disagree, the spec wins.

## 1. Files

| File | What it is |
|---|---|
| `reference.html` | The working design in one file. Demo data; nothing is saved. Its fonts come from the web. |
| `house.css` | The stylesheet: the source of every colour, radius and type choice. |
| `prototype.dc.html` | The prototype's source: exact behaviour and wording. Not app code. |
| `fidelity.json` | The views to capture and the token values to expect. |

Open any view from the address: `reference.html#place=<id>&look=<look>&theme=<theme>`. The window's width picks the layout. Add `&data=empty`, `calm`, `long` or `many` for its states.

## 2. Written against

`master` at `8a44c1d`: `shell/src/modules/house`, `shell/src/modules/handModule.tsx`, `apps/chores`, `apps/pantry`, `apps/shopping`, `apps/prices`, `packages/guide/pages/house.md`, and ADRs 0043, 0050, 0053, 0055, 0064, 0066, 0082, 0084, 0100 and 0133.

## 3. What is decided

1. House keeps its places. One by one and Go shopping are modes you step into from a place and leave at any time.
2. On a phone the top is only for reading. Everything you tap is at the bottom, the main action lowest.
3. Hand off adds to the Shopping list in one tap, with Undo. The form stays behind the arrow.
4. Put away is offered after shopping and never counts anything by itself.
5. The Shopping list shows prices recorded in Prices, matched by exact name, and can note a shelf price.
6. One look and theme for Lifeline, stored per Workspace; a Module may override it, and an App may override its Module on its own page. Cards follow the page they are on.
7. A Workspace that never chose keeps today's look, listed first as "Lifeline". Themes are Dark, Light and Match my device.
8. On a phone, House settings are in Home's ⋯, not in the row of places.
9. A trip left open ends by itself the next day. What was ticked stays Bought.
10. One by one looks for expiring food as far ahead as Home's Expiring soon Card does.

## 4. The layout

- **Window and full screen.** An icon rail with labels (Home, Chores, Pantry, Shopping, Calendar; Settings at its foot; a count on Chores when something is overdue, and on Shopping during a trip). A title bar: name, a one-line status, Search or add, the place's own buttons. Below it one row of controls, then the page in columns: up to three, two for Chores.
- **Phone.** Title and status on top, the page, then the controls with the main action nearest the thumb, then the row of House's places. In the app that row is in the Phone dock, above Core's own Phone bar, which stays.
- **Cards** have a title, a count and rows. A row is a tick or nothing, a name, tags and a second line, and at most one action. Names wrap; they are never cut.
- **Sheets** are centred on the desk and rise from the bottom on a phone, with their buttons pinned. The Peek opens from the right, or from the bottom on a phone.
- **Every change** says what it did in a message with Undo. On a phone the message sits above the controls and never covers them.

## 5. Viewports

`window` 1000 × 680, `full` 1440 × 900, `phone` 400 × 800.

## 6. Screens

| Place id | Holds | Existing, changed or new | States |
|---|---|---|---|
| `home` | Chores due today, Shopping list, Running low, Expiring soon, and the Chore heatmap if added; Edit; One by one | Existing Cards (ADR 0066); One by one is new | Empty (each Card says what is missing), calm, long, many |
| `chores` | Counts that filter; search; Overdue, Due today, Upcoming, Paused, Archived; each row's ⋯ (Tomorrow, Move to day, Edit, Pause) | Counts, search and moving from the row are new; the rest existing | Empty, nothing found, long, many |
| `pantry` | Storages with their Provisions and steppers; search; Quick add; running-low and check-by-date chips; Hand off, Hand off N low | Chips changed; one-tap Hand off and the handed-off mark are new | Empty (make a Storage first), long, many |
| `shopping` | Needs by Aisle; Aisle tools; Bought recently; Need; Check a price; Go shopping; Put away N when something waits | Go shopping, prices and Put away are new | Empty, long, many |
| `calendar` | Month and Upcoming for Chores, with a Tag filter and Go to a day | Existing | Empty, long, many |
| `settings` | House's look; each App's look; After shopping; Edit Home and Reset | New. "All of Lifeline" is drawn here only to show how it flows down; it belongs in Lifeline's Settings | – |
| `one-by-one` | One thing, its actions, what comes after | New | Nothing left, with what was skipped |
| `shop-picker` | The Shops, how many of your things each is cheapest for, Somewhere else | New | No Shops: skipped |
| `trip` | One Aisle, large rows with prices, the basket count, Forgot something, Next or Finish; on the desk also the walk | New | Last Aisle, all ticked, nothing to buy |
| `trip-whole-list` | Every Aisle, and In the basket | New | Many |
| `price-sheet` | Usual price per Shop, the latest promo apart, the shelf price and its comparison, Note price | New | One Shop, promo only |
| `price-unknown` | The same for a Need no Product matches: link another name, choose count, weight or volume | New | – |
| `check-price` | Any Product, searched | New | No match |
| `put-away` | What was bought: tick, Storage, amount, "Was 0, will be 1" or "New in the Pantry" | New | Nothing waiting, no Storage |

Loading and error: as today.

## 7. Phone rules

- Every target is at least 44 px; the main button of a mode is at least 58 px high.
- Controls take at most two rows, then the row of places, which doesn't scroll.
- Fields use at least 16 px text, so the phone doesn't zoom in.

## 8. Looks and themes

Look ids `pro` and `play`; themes `dark` and `light`. A look never adds, removes or moves anything.

| Design | App token | Use | pro-dark | pro-light | play-dark | play-light |
|---|---|---|---|---|---|---|
| `--bg` | `--background` | Page | `#181c20` | `#f4f1e8` | `#23211e` | `#fff7e8` |
| `--panel` | `--card` | Cards, sheets, menus | `#1e2328` | `#faf8f2` | `#2c2a26` | `#fffdf8` |
| `--raise` | `--muted`, `--accent` | Quiet buttons, tags, the current row | `#282e34` | `#ebe6d5` | `#3a3731` | `#ffecc8` |
| `--track` | `--secondary` | Bars and empty heat cells | `#2e353b` | `#dcd8c8` | `#413d36` | `#f0e2c6` |
| `--ink` | `--foreground` | Text | `#cdc9be` | `#2a3630` | `#d9d2c5` | `#3a342d` |
| `--mute` | `--muted-foreground` | Second lines, counts | `#969e97` | `#56635a` | `#aaa193` | `#6b6257` |
| `--line` | `--border` | Lines between rows, Card edges | `#313940` | `#cfd3c8` | `#403c35` | `#ead9b6` |
| `--acc` | `--primary` | The main button, Card titles in Pro | `#bfab78` | `#1f5c43` | `#e8c36a` | `#5a3df0` |
| `--bg` | `--primary-foreground` | Text on the main button | `#181c20` | `#f4f1e8` | `#23211e` | `#fff7e8` |
| `--pos` | `--success` | Ticks, Cheapest, progress | `#74c79a` | `#1f5c43` | `#7fd1a6` | `#0c7a4d` |
| `--neg` | `--destructive` | Overdue, Low, Out | `#e58f80` | `#a3271a` | `#ee9a8b` | `#b5321b` |
| `--rail` | `--sidebar` | The rail and the phone row | `#121518` | `#1f5c43` | `#3a3731` | `#ffecc8` |
| `--rail-ink` | `--sidebar-foreground` | Text on the rail | `#a9b0a9` | `#d9e6db` | `#d9d2c5` | `#3a342d` |
| `--rule` | none today | The heavier top edge of a Card in Pro | `#5a636b` | `#93a096` | `#14120f` | `#8c7b62` |
| `--ol` | none today | Outlines and hard shadows in Play | – | – | `#14120f` | `#8c7b62` |

| Dressing | Pro | Play |
|---|---|---|
| Text | Inter, 13.5 px | Figtree, 14.5 px |
| Titles | IBM Plex Serif, 600 | Bricolage Grotesque, 800 |
| Figures | IBM Plex Mono | Bricolage Grotesque |
| Radius | 2 px | 12 px; Cards 18 px |
| Edges | 1 px line, with a heavier top edge | 1.5 px outline |
| Shadows | None on Cards | Hard: 3 px on Cards, 1.5 px on buttons |

These are Money's values, except two made darker to reach 4.5:1: `--mute` in pro-light and `--neg` in play-light. Use these for both Modules.

## 9. Where the design differs from the app today

| Change | Replaces | Decision record |
|---|---|---|
| A Need shows prices, live | Nothing read from another App (ADR 0055) | New, in the prices spec |
| A Handoff can be accepted without a dialog | Nothing written until the dialog saves (ADR 0050) | New, in the Hand off spec |
| What was bought can be put away | Counting by hand | New, in the Put away spec |
| Look and theme | Always dark | New, in the theme spec |

Every one of them also changes `packages/guide/pages/house.md`.

## 10. Yours to decide

One thing for the owner: what moving a chore to another day means. The question and a recommendation are in the layout spec, which waits for the answer. The builder may choose how rows wrap between the three widths.

## 11. Do not copy

- The demo data, the fixed "today" (13 November 2026) and `&data=`.
- The prototype's controls, icons and markup: use `@lifeline/ui`.
- Its rail logo, and its row of places standing in for Core's Phone bar.
- Its ticks during a trip, which it settles at the end. In the app a tick makes a Need Bought at once.
- Its settings: they lack "Lifeline" (today's look) and Match my device (§ 3, item 7).
- Its fixed 7 days for expiring food, and its 90-day limit on prices: use Prices' own rule for usual and cheapest, and show the date.

## 12. Left as it is

The Hub, Windows and Phone bar; the Schedule and Calendar rules; Chores' schedules; Bases; the connector; Prices' own screens, except a Product's Aliases.

## 13. Done when

- [ ] Each place matches `reference.html` at the three viewports, in every look and theme the app has by then.
- [ ] Every line of House's features today still has a place.
- [ ] Text contrast is at least 4.5:1, and phone targets at least 44 px.
- [ ] The longest names, empty places and many items hold up.
- [ ] `pnpm check:ui` passes, and the Guide says what House now does.

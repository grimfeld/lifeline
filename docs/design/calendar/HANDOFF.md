# Calendar: design handoff

The settled design of Lifeline's Calendar: Upcoming, Day, 3 Day, Week, Month, and the Events page beside them. Where this file and `reference.html` disagree, this file wins. Where a spec and this file disagree, the spec wins.

## 1. Files

| File | What it is |
|---|---|
| `reference.html` | The working design in one file. Made-up data; nothing is saved. Its fonts come from the web. |
| `calendar.css` | The stylesheet: the source of every colour, radius and type choice. Its first part is Money's. |
| `prototype.dc.html` | The prototype's source: exact behaviour and wording. Not app code. It also holds two layouts that were not chosen (`opt` "b" and "c"); read only what runs for "a". |
| `fidelity.json` | The views to capture. |

Open any view from the address: `reference.html#place=<id>&look=<look>&theme=<theme>`. The window's width picks the layout: below 768 px the phone, from 1300 px full screen. Add `&data=full`, `long` or `empty` for its states (`full` and `empty` on `day`, `long` on `three-day`).

## 2. Written against

`master` at `544f52d8`: `shell/src/surfaces`, `packages/core/src/calendarViews.ts`, `packages/core/src/contracts`, `apps/calendar`, `packages/guide/pages/calendar.md`, `CONTEXT.md`, and ADRs 0028, 0054, 0063, 0064, 0133, 0143 and 0150.

## 3. What is decided

1. Each view has one purpose. They are not the same data at different scales.
   - **Upcoming** reads what is scheduled.
   - **Day** says what is next, and lets you bring the plan back in line with what really happened.
   - **Week** and **3 Day** plan the short term: arrange work, find openings, fill them.
   - **Month** plans ahead and moves Events.
2. An **Opening** is a free stretch of a day. Day, 3 Day and Week draw them, and each can be filled in place.
3. Upcoming holds only what is scheduled. A Task or Chore is there only through a Time block.
4. Month has no Unplaced pool. Tasks and Chores are a count on each day until you switch them on.
5. A phone that has no remembered view opens on Day, a desk on Week.
6. Anything you can drag can also be picked up and put down with two taps.
7. A Module's Calendar (House's) is untouched by rules 1 to 5: it keeps listing its own work.
8. Nothing the Calendar does today is lost, except what rules 3 and 4 move elsewhere.

## 4. The layout

- **Window and full screen.** The Calendar's places down the left: Upcoming, Day, 3 Day, Week, Month, Events, and Settings at the foot. A title with its dates. One row of controls: previous, the date, next, Today, the New event line, Filter, and the view's own control (the pool in Day, 3 Day and Week; "Tasks and Chores" in Month). Then the view, with the side panel on its right where it has one.
- **Phone.** Title on top, for reading. At the bottom, in the Phone dock: the view's controls, then the seven places in one row of equal tabs that doesn't scroll. Core's Phone bar stays under it; the prototype leaves it out.
- **Panels** (Fill, Filter, Running late) open beside the page on a desk and as a sheet on a phone, with their buttons pinned.

## 5. Viewports

`window` 1000 × 680, `full` 1440 × 900, `phone` 400 × 800.

## 6. Screens

| Place id | Holds | Existing, changed or new | States |
|---|---|---|---|
| `upcoming` | Scheduled things by day; quiet stretches folded; Earlier; Show more; free time under each day | Changed: no unscheduled work | Today empty: "Nothing scheduled"; `long`; `full` |
| `day` | The hours, Openings, any-time row; the side panel: Now, Next, Not done, what fits, and the pool folded | Hours existing; the panel and Openings new | `full`, `empty`; something running; nothing left today; a past day (no panel, no Openings) |
| `day-now` | On a phone, the same panel as a sheet, from one line above the controls | New | As `day` |
| `day-late` | Running late: by how much, whether Events move too, what moves, what keeps its hour | New | Nothing to move; something that no longer fits today |
| `three-day`, `week` | The hours, Openings, free time under each date, any-time row; the pool, with "Work without a place" and "Free this week" above it | Openings and the two figures new | `long`; no Openings; an empty pool |
| `week-fill` | What fits one Opening: work due, unplaced work, templates, New event | New | Nothing fits |
| `week-pick` | An item picked up: a bar names it, Openings long enough light up, the others say "Too short" | New | |
| `month` | Events, Deadlines and Occasions; work as "3 to do" | Changed | "+8 more" |
| `month-move` | An Event picked up: each day says free, busy or all day at its hour | New | |
| `month-work` | Month with Tasks and Chores switched on | As Month today | |
| `events`, `templates`, `blockers` | The Events page, now a place of the Calendar, with a search | Search new; the rest existing | Nothing found; as today |
| `settings` | Look, and what is shown | New | |
| `filter` | Tags, then a switch for each kind of item and one for Openings | Switches new | No Tags |
| `unplaced` | On a phone, the pool as a sheet | Existing drawer | Nothing unplaced |
| `house-upcoming`, `house-month` | House's Calendar, for comparison only | As today | |

Loading and error: as today.

## 7. Phone rules

- Everything you tap is at the bottom, except what is on the hours or in the list itself.
- Targets are at least 44 px. An Opening too short for that height (30 minutes) is drawn to scale, and the whole band is its button.
- The strip of seven days stays above the hours in Day, as today.

## 8. Looks and themes

Look ids `pro` and `play`; themes `dark` and `light`. They are Money's Pro and Play, with the same values: see Money's look spec (#953) and the table in #946. The Calendar adds only the colours of its kinds of item, which are the app's own today. A look never adds, removes or moves anything. Until the looks spec is built, build every place in Lifeline's theme.

On a light theme, text on a tinted day in Month (an Event picked up) needs a darker green than `--success` to reach 4.5:1.

## 9. Where the design differs from the app today

| Change | Replaces | Decision record |
|---|---|---|
| Each view has one purpose; Upcoming holds only what is scheduled; Month has no pool | ADR 0063 in part | New, in the Upcoming spec |
| The Calendar has places, Events among them, as a fixed row on a phone | ADR 0063, 0064 rule 5 and 0133 in part | New, in the places spec |
| Openings | Free time only Push could see (ADR 0054) | Glossary entry |
| The Calendar Surface takes the Calendar App's theme | Core's Surfaces wear Lifeline's theme (ADR 0143) | New, in the looks spec |

Every one also changes `packages/guide/pages/calendar.md`.

## 10. Yours to decide

Nothing for the owner. The builder may choose how controls wrap between the three widths.

## 11. Do not copy

- The data, the fixed "now" (11:20 on Friday 13 November 2026) and `&data=`.
- The prototype's controls, icons and markup: use `@lifeline/ui`.
- Its seven tabs standing in for Core's Phone bar, its logo, and its Commands button: Lifeline's palette is Core's.
- Undo after completing something: the app can't un-complete.
- An hour for work with no Estimate: the app uses 30 minutes.
- Its light and dark switch: that is Lifeline's own setting.

## 12. Left as it is

The Hub, Windows and Phone bar; Peeks, except "Pick up" and the free days in an Event's; Push's rules; attached blockers; templates; the Cards; House's Calendar; the connector; subscriptions.

## 13. Done when

- [ ] Each place matches `reference.html` at the three viewports.
- [ ] Everything in the Guide's Calendar page still has a place, or the page says where it went.
- [ ] Text contrast is at least 4.5:1, and phone targets at least 44 px.
- [ ] The longest titles, an empty day and a very full day hold up.
- [ ] `pnpm check:ui` passes, and the Guide says what the Calendar now does.

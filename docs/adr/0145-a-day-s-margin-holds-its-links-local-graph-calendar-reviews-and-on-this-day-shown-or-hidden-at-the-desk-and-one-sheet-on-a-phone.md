---
status: accepted
amends: ADR 0068 (in part — the amendment's Journal sidebar becomes a Day's margin, and a Day's local graph comes back in it)
amended-by: ADR 0148 (in part — a review's page takes the margin)
---

# A Day's margin holds its links, local graph, calendar, Reviews and On this day, shown or hidden at the desk and one Sheet on a phone

ADR 0068's amendment put a Day's unlinked names and Backlinks at the top of the Journal sidebar, above the calendar, Reviews and On this day, and hid the editor's own links panel on Days because "it would only repeat the sidebar, and a Day's local graph adds little". On a phone only a Links button in the Phone dock opened that sidebar, so the calendar, Reviews and On this day were there at the desk and missing on the phone, and the column could not be put away while writing.

What lies beside a Day is its **margin**, in this order: its **Links** (the Day's Memories with Remember, its unlinked names, its Backlinks and its **local graph**, with one or two steps and its missing pages), its month as a small calendar, the **Reviews** it belongs to, and **On this day**.

- **At the desk** one button in the Day's date bar, and `Ctrl+\` (`⌘\` on a Mac), shows and hides it. The choice is kept on the device, never synced. Hidden, the page keeps a readable width and the button counts the Day's unlinked names. `Ctrl+\` is reserved for Lifeline, so no Command can be bound to it.
- **Below the desk's width** (a phone, a narrow Window) one button in the Phone dock, named Margin, opens all of it as one bottom Sheet with a part for each of the four. Following anything in it closes the Sheet. This replaces the amendment's Links button.
- **The local graph comes back, in the margin only.** The editor's own links panel stays hidden on Days, as the amendment says: the margin is where a Day's connections live, and the graph is one of them, so it no longer needs the editor's panel to show it. Periods (Week, Month, Quarter, Year) keep their column as it is, without the graph, until the Journal's period views are reworked.

Nothing in the margin is stored: it gathers today's parts under one name.

## Considered options

- **Amend ADR 0068 in place, with a second amendment** — rejected: 0068 is about splitting writing into five Modules; a second amendment about one Day's layout would bury it there, where nobody reading about the five Modules would look.
- **Leave the graph out of the margin** — rejected: the margin is meant to hold everything about a Day's connections in one place, and the graph is the one view of them that shows more than one step.
- **A margin on every Journal page, periods included** — deferred to the period views' own work.

## Consequences

- At the desk a Day can be read and written at a readable width with nothing beside it, and the margin comes back with one key.
- On a phone everything that lies beside a Day at the desk is one tap away.
- The Day's local graph is drawn again beside the Day; a period's column still has none.

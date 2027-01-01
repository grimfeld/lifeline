---
status: accepted
amends: ADR 0063 (in part — views switched from tabs or a menu, and a phone opening on Upcoming), ADR 0064 (in part — rule 5, selectors rather than tabs), ADR 0133 (in part — the Calendar App's Events is not a Window)
---

# The Calendar has places, Events among them, and a phone shows them as one row

The Calendar is a Surface, but it is used like a Module. So it gets a Module's frame: its views, Events and its Settings are places down the left of its Window, and one row of equal tabs in the Phone dock. Events opens in the Calendar's Window, no longer full screen over the Hub.

A phone opens on Day, which says what is next. The Calendar still remembers the last view on each device.

A Calendar embedded in a Module keeps its own small header: the Module already has places.

## Considered options

- **Four tabs and the rest behind "More"**, as Money does (ADR 0150): rejected. Seven places fit at 44 px each, and views are switched often.
- **The tabs in place of the Phone bar**, as the prototype drew them: rejected. The Phone bar is Core's, the same everywhere.

---
status: accepted
amends: ADR 0009 (in part — a Day's own page draws its Daylog under its date, not from its block)
---

# A Day's page draws its own Daylog folded under its date, and its block in the text is left out there

ADR 0009 brings other Apps' facts into a note through fenced `daylog` blocks drawn live where they stand. On a Day that put a block of what the other Modules recorded among the person's own words, so on a busy day they scrolled before they could write.

A Day's page now opens on its words. Right under the date it draws **What happened**, folded, with its count ("What happened · 6"), beside the Day's Mood and how many words it holds. Unfolded it lists the same lines, in the same order and leading to the same places, as the Daylog block did. It folds again each time a Day opens. On a day still ahead it is named **Planned**.

The Day's page leaves out a plain `daylog` block of its own date, in writing and in reading mode, so the Daylog is not drawn twice. The text itself is never changed: raw text still shows the block, and the Day's Peek, its Base and the Vault still draw it, so Day Templates keep their block. A block that names another date or some Apps still draws where it stands.

The Daylog Contract gains an optional read for a stretch of dates, a **day mark**: for each date, a label, a colour and what opens it. The Journal can't import the Mood App, so the Day's Mood reaches its page through the day marks; only Mood provides them. Reading a stretch at once is what a year of days needs, which `useDaylog` can't do cheaply, since it runs every provider for each date. Setting a Mood from the page opens Mood's own dialog on that date; the Journal never writes a Mood itself.

## Considered options

- Rewriting each Day to drop its block — rejected: no Day is rewritten, and the Peek and the Vault still draw from it.
- The editor drawing the fold itself — rejected: the editor knows text, not Days; the Day's page draws it in the editor's banner, and a new editor option leaves the block out.
- The Journal reading Mood through `useDaylog` — rejected: one provider's row isn't a mark with a colour and an action, and a stretch of dates would run every provider per date.

## Consequences

- A Day's page shows the Daylog once, folded, wherever its block sits in the text.
- Any App may later offer a day mark; the Journal shows the first one it finds for a date.

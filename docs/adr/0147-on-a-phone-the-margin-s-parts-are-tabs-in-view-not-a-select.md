---
status: accepted
amends: ADR 0064 (in part — the Journal margin's parts stay tabs on a phone)
---

# On a phone the margin's parts are tabs in view, not a select

ADR 0064 turns every tab bar into a select on a phone, and the kit's `TabsList` does it by itself. The margin's Sheet (ADR 0145) followed it: its parts, Links, Calendar, Reviews and On this day, sat behind a select, so reaching one took two taps and nothing said what the Sheet held until the select was opened.

In the margin's Sheet the parts stay **tabs in view** in a narrow container (a phone, a narrow Window), along the Sheet's bottom, nearest the thumb. One tap shows a part. The tabs are 44 px each way, on one line, and none is cut at 360 px, with a review's fifth part (Reports) too.

This is an exception for the margin alone. ADR 0064's rule stands everywhere else: it answers a page's Phone dock, where tabs share one line with other controls. Here they have a line of their own in a Sheet, and there are five short labels at most. `TabsList` takes `keepTabs` for it, and `pnpm check:ui` flags `keepTabs` unless the line carries `ui-allow: keep-tabs` and a reason, so another screen can't take it unnoticed.

## Considered options

- **Keep the select** — rejected: two taps for each part, and the parts are hidden until it opens.
- **Let any `TabsList` with few choices stay tabs on a phone** — rejected: it would change other screens, in docks where the line is shared.
- **Tabs at the Sheet's top** — rejected: out of the thumb's reach, and they would move with each part's height, the Sheet growing upwards.
- **A Close button beside the tabs, as in the prototype** — left out: five tabs fill the line at 360 px, and a tap outside the Sheet or following something already closes it.

## Consequences

- A part added to the margin must still fit the line at 360 px; past that, the select comes back.
- The tabs come first for the keyboard and a screen reader though they are drawn last, so a tab still leads into its part.

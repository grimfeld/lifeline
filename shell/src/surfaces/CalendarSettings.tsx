import { useId } from "react";
import { Page, PageHeader, usePhone } from "@lifeline/ui";
import { CALENDAR_FRESH_VIEW, CALENDAR_VIEW_TITLES } from "@lifeline/core";
import { freshView, remembered } from "./calendarOpening";
import { KindSwitches } from "./CalendarFilter";

/**
 * The general Calendar's Settings (ADR 0152), a place at the foot of its
 * places at `/calendar/settings`: what the Calendar opens on, and which kinds
 * of item it shows (Filter's switches). Back returns to the view it was opened
 * from, as any step in a Window's history.
 */
export function CalendarSettings() {
  const isPhone = usePhone();
  const headingId = useId();
  const kindsId = useId();
  const last = remembered("general", isPhone);
  const device = isPhone ? "phone" : "desk";
  return (
    <Page>
      <PageHeader title="Settings" documentTitle="Calendar settings" />
      <section className="flex min-w-0 flex-col gap-2" aria-labelledby={headingId}>
        <h2 id={headingId} className="text-muted-foreground text-sm font-medium">
          Opens on
        </h2>
        <p className="text-sm">
          The Calendar opens on the view you last used, on each device.{" "}
          {last ? (
            <>
              On this {device}, that is <strong>{CALENDAR_VIEW_TITLES[last]}</strong>.
            </>
          ) : (
            <>
              This {device} next opens on <strong>{CALENDAR_VIEW_TITLES[freshView(isPhone)]}</strong>.
            </>
          )}
        </p>
        <p className="text-muted-foreground text-sm">
          A new phone starts on {CALENDAR_VIEW_TITLES[CALENDAR_FRESH_VIEW.phone]}, a new desk on {CALENDAR_VIEW_TITLES[CALENDAR_FRESH_VIEW.desk]}. A link that names a view
          always opens that view.
        </p>
      </section>
      <section className="flex min-w-0 flex-col gap-2" aria-labelledby={kindsId}>
        <h2 id={kindsId} className="text-muted-foreground text-sm font-medium">
          Shown on the Calendar
        </h2>
        <KindSwitches />
        <p className="text-muted-foreground text-sm">Time blockers always stay, so you never plan over them.</p>
      </section>
    </Page>
  );
}

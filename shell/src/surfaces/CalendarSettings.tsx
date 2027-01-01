import { useId } from "react";
import { Page, PageHeader, usePhone } from "@lifeline/ui";
import { CALENDAR_FRESH_VIEW, CALENDAR_VIEWS, type CalendarView } from "@lifeline/core";
import { remembered } from "./calendarOpening";

const titleOf = (v: CalendarView) => CALENDAR_VIEWS.find((x) => x.id === v)!.title;

/**
 * The general Calendar's Settings (ADR 0152), a place at the foot of its
 * frame at `/calendar/settings`: what the Calendar opens on. Back returns to
 * the view it was opened from, as any step in a Window's history.
 */
export function CalendarSettings() {
  const isPhone = usePhone();
  const headingId = useId();
  const last = remembered("general", isPhone);
  const device = isPhone ? "phone" : "desk";
  return (
    <Page>
      <PageHeader title="Settings" />
      <section className="flex min-w-0 flex-col gap-2" aria-labelledby={headingId}>
        <h2 id={headingId} className="text-muted-foreground text-sm font-medium">
          Opens on
        </h2>
        <p className="text-sm">
          The Calendar opens on the view you last used, on each device.{" "}
          {last ? (
            <>
              On this {device}, that is <strong>{titleOf(last)}</strong>.
            </>
          ) : (
            <>
              This {device} has not shown it yet, so it opens on <strong>{titleOf(CALENDAR_FRESH_VIEW[device])}</strong>.
            </>
          )}
        </p>
        <p className="text-muted-foreground text-sm">
          A new phone starts on {titleOf(CALENDAR_FRESH_VIEW.phone)}, a new desk on {titleOf(CALENDAR_FRESH_VIEW.desk)}. A link that names a view
          always opens that view.
        </p>
      </section>
    </Page>
  );
}

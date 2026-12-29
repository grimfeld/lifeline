/** The margin's parts, each a tab of its Sheet below the desk's width (CONTEXT.md "Margin"); Reports are a review's alone (ADR 0146). */
export type MarginTab = "links" | "calendar" | "reviews" | "on-this-day" | "reports";

/** What the margin sits beside: a Day, or a review (a Week, Month, Quarter or Year, ADR 0146). */
export type MarginOf = "day" | "period";

/**
 * The tabs of the margin's Sheet, in the margin's order: Links while there is
 * a Document to link from (a written Day, a started review), the calendar,
 * Reviews, On this day, and beside a review its Reports last.
 */
export function marginTabs(hasDoc: boolean, of: MarginOf = "day"): MarginTab[] {
  const tabs: MarginTab[] = hasDoc ? ["links", "calendar", "reviews", "on-this-day"] : ["calendar", "reviews", "on-this-day"];
  return of === "period" ? [...tabs, "reports"] : tabs;
}

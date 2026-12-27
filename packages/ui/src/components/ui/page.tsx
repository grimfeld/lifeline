import type * as React from "react";
import { cn } from "../../lib/utils";
import { useDocumentTitle } from "../../lib/useDocumentTitle";

/**
 * A page's frame: centred, one column, the same gutter everywhere — `p-4` on a
 * phone, `p-6` on the desk. `reading` (the default) is for lists and text,
 * `wide` for boards, grids and tables. (CODING_STANDARDS.md § UI › Layout)
 */
function Page({
  width = "reading",
  className,
  ...props
}: React.ComponentProps<"div"> & { width?: "reading" | "wide" }) {
  return (
    <div
      data-slot="page"
      data-width={width}
      className={cn(
        "mx-auto grid w-full min-w-0 grid-cols-1 gap-4 p-4 cq-md:p-6",
        width === "wide" ? "max-w-6xl" : "max-w-3xl",
        className,
      )}
      {...props}
    />
  );
}

/** Each page title size's classes. Lifeline's theme draws `lg` and `sm` as the pages that use them were written. */
const TITLE_SIZES = {
  default: "title-page tracking-tight",
  lg: "title-page-lg tracking-tight",
  sm: "title-page-sm",
} as const;

/**
 * A page's title, in the theme's title font, weight and size (the `title-*`
 * tokens). `PageHeader` draws it in its row; a page whose header row holds more
 * than a title and its actions (a way back before it, badges) uses it alone.
 *
 * It names the browser tab too ("<title> · Lifeline"); a title that is not
 * plain text passes `documentTitle` for that.
 */
function PageTitle({
  title,
  documentTitle,
  size = "default",
  className,
}: {
  title: React.ReactNode;
  documentTitle?: string;
  size?: keyof typeof TITLE_SIZES;
  className?: string;
}) {
  useDocumentTitle(documentTitle ?? (typeof title === "string" ? title : undefined));
  return (
    <h1 data-slot="page-title" className={cn("title-face min-w-0", TITLE_SIZES[size], className)}>
      {title}
    </h1>
  );
}

/**
 * A page's title row: the title, and its actions (children) at the end. A
 * long title wraps beside the actions, which keep their size (ADR 0065).
 * Controls that belong in the Phone dock stay in a `PhoneDock` inside the
 * actions — on a phone they move down, and the title has the row. The title is
 * a `PageTitle`: its `size`, and the browser tab's name, are that one's.
 */
function PageHeader({
  title,
  documentTitle,
  size,
  className,
  children,
  ...props
}: Omit<React.ComponentProps<"div">, "title"> & Pick<React.ComponentProps<typeof PageTitle>, "title" | "documentTitle" | "size">) {
  return (
    <div data-slot="page-header" className={cn("flex min-w-0 items-center gap-2", className)} {...props}>
      <PageTitle title={title} documentTitle={documentTitle} size={size} className="flex-1" />
      {children && <div className="flex shrink-0 items-center gap-2 cq-max-md:empty:hidden">{children}</div>}
    </div>
  );
}

/**
 * What an empty list says instead: a short message and, where it makes sense,
 * the action that adds the first one.
 */
function EmptyState({
  action,
  className,
  children,
  ...props
}: React.ComponentProps<"div"> & { action?: React.ReactNode }) {
  return (
    <div
      data-slot="empty-state"
      className={cn(
        "text-muted-foreground flex flex-col items-center gap-3 rounded-lg border p-8 text-center text-sm",
        className,
      )}
      {...props}
    >
      <p>{children}</p>
      {action}
    </div>
  );
}

export { Page, PageHeader, PageTitle, EmptyState };

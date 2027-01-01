import type { CSSProperties, ReactNode } from "react";
import { Card, CardContent, CardHeader, CardTitle, cn } from "@lifeline/ui";
import { appById, settingsTags, TagFilterProvider, type CardDef, type CardSettings } from "@lifeline/core";
import { CardBoundary } from "./ErrorBoundary";

/** A Card's own content, as every page that draws one does: a Card that throws breaks only itself (#301); new settings try it again. */
export function CardContentOf({ def, settings, configure }: { def: CardDef; settings: CardSettings; configure: () => void }) {
  const Body = def.component;
  const body = <Body settings={settings} configure={configure} />;
  return (
    <CardBoundary resetKey={JSON.stringify(settings)}>
      {/* Page filter ∧ this instance's own `tags` setting (ADR 0014); non-filterable Cards ignore both. */}
      {def.tagFilterable ? <TagFilterProvider tags={settingsTags(settings)}>{body}</TagFilterProvider> : body}
    </CardBoundary>
  );
}

/**
 * A Card's frame: its App's dot and `title` in the header, `actions` beside
 * them, `toolbar` under the header, then the content. Overview's grid, a Screen
 * and a Module's own page draw the same one.
 */
export function CardFrame({
  appId,
  title,
  titleAs,
  actions,
  toolbar,
  className,
  contentClassName,
  style,
  children,
  ...data
}: {
  appId: string | undefined;
  title: ReactNode;
  /** `h3` under a section that has its own heading. */
  titleAs?: "h3";
  actions?: ReactNode;
  toolbar?: ReactNode;
  className?: string;
  contentClassName: string;
  style?: CSSProperties;
  children: ReactNode;
  "data-spend-card"?: boolean;
}) {
  return (
    <Card {...data} className={cn("gap-2 overflow-hidden py-3", className)} style={style}>
      <CardHeader className="flex items-center gap-2 px-3">
        <CardTitle as={titleAs} className="flex min-w-0 flex-1 items-center gap-2 text-sm">
          <span
            aria-hidden
            className="size-2 shrink-0 rounded-full"
            style={{ background: (appId ? appById(appId)?.color : undefined) ?? "var(--muted-foreground)" }}
          />
          {title}
        </CardTitle>
        {actions}
      </CardHeader>
      {toolbar}
      <CardContent className={cn("min-h-0 px-3", contentClassName)}>{children}</CardContent>
    </Card>
  );
}

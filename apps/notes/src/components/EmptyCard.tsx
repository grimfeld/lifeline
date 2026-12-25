import type { ReactNode } from "react";
import { useLinkIndexFresh } from "@lifeline/core";
import { cn } from "@lifeline/ui";

/** What a Card says when it has nothing to show: only once the Documents and the links between them have been read, as until then every list is empty. */
export function EmptyCard({ children, className }: { children: ReactNode; className?: string }) {
  if (!useLinkIndexFresh()) return null;
  return <div className={cn("text-muted-foreground flex h-full items-center justify-center text-sm", className)}>{children}</div>;
}

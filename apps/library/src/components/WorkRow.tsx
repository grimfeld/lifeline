import { Link } from "react-router";
import { Badge, cn, TagChips } from "@lifeline/ui";
import { AlertTriangle, ShoppingCart } from "lucide-react";
import { workType } from "../domain/workTypes";
import type { Work } from "../domain/types";
import { isBuySignal, isStale, slotAge } from "../domain/rules";
import { workHref } from "../constants";
import { Cover } from "./Cover";
import { WorkActionsMenu } from "./WorkActions";
import { ACQ_LABEL } from "../domain/types";
import { AuthorNames } from "./AuthorNames";

/** One work on an Author's page. */
export function WorkRow({ item, all }: { item: Work; all: Work[] }) {
  const def = workType(item.type);
  const slotted = item.slot > 0;
  const age = slotAge(item);
  const stale = isStale(item);
  const buy = isBuySignal(item);
  const reading = item.engagement === "IN_PROGRESS";

  return (
    <div className="bg-card flex items-center gap-3 rounded-lg border px-2 py-1.5">
      <Cover item={item} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <Link to={workHref(item.id)} className="truncate text-sm font-medium underline-offset-2 hover:underline">
            {item.title}
          </Link>
          {slotted && <span className="text-muted-foreground shrink-0 text-xs">#{item.slot}</span>}
        </div>
        <div className="text-muted-foreground truncate text-xs">
          <AuthorNames item={item} stop />
          {item.authors.length && item.year ? " · " : ""}
          {item.year || ""}
        </div>
        {(item.tags ?? []).length > 0 && <TagChips tags={item.tags} size="xs" className="mt-0.5" />}
        <div className="mt-1 flex flex-wrap items-center gap-1">
          {buy && (
            <Badge variant="default" className="gap-1">
              <ShoppingCart className="size-3" /> buy this
            </Badge>
          )}
          {reading && <Badge>{def.engagement.IN_PROGRESS}</Badge>}
          {!slotted && !reading && <Badge variant="outline">{ACQ_LABEL[item.acquisition]}</Badge>}
          {!slotted && item.engagement !== "UNSTARTED" && !reading && <Badge variant="secondary">{def.engagement[item.engagement]}</Badge>}
          {slotted && age !== null && (
            <span className={cn("flex items-center gap-1 text-xs", stale ? "text-destructive" : "text-muted-foreground")}>
              {stale && <AlertTriangle className="size-3" />}
              {age}d in this slot
            </span>
          )}
        </div>
      </div>

      <WorkActionsMenu item={item} all={all} />
    </div>
  );
}

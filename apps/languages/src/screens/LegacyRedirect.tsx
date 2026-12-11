import { Navigate, useLocation } from "react-router";
import { useLiveQuery } from "@lifeline/core";
import { ScreenLoading } from "@lifeline/ui";
import { activeTopicId } from "../data/repo";
import { legacyHref } from "../places";

/**
 * The old App screen, `/app/languages`, now only a way in (#751): no tab lands
 * on Today, `?tab=` on that section of the last opened Topic (`legacyHref`).
 * It waits for the Topics, so a tab never falls to Today for want of them.
 */
export function LegacyRedirect() {
  const { search } = useLocation();
  const to = useLiveQuery(async () => legacyHref(search, await activeTopicId()), [search]);
  return to ? <Navigate to={to} replace /> : <ScreenLoading />;
}

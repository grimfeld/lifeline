import { useEffect, useState } from "react";
import { dayKey } from "../domain/aggregate";

const systemClock = () => new Date();

/**
 * "Now", for what is judged by the local day (today's amount against a Quota,
 * the Streak): the same Date all day, and a new one once a new local day has
 * begun and the app is looked at again (focus, or the tab shown). Core has no
 * such hook (spec #772): the Stats App notices the new day itself. `clock` is
 * for tests.
 */
export function useToday(clock: () => Date = systemClock): Date {
  const [now, setNow] = useState(clock);
  useEffect(() => {
    const look = () => {
      if (document.visibilityState === "hidden") return;
      const next = clock();
      setNow((prev) => (dayKey(prev) === dayKey(next) ? prev : next));
    };
    document.addEventListener("visibilitychange", look);
    window.addEventListener("focus", look);
    return () => {
      document.removeEventListener("visibilitychange", look);
      window.removeEventListener("focus", look);
    };
  }, [clock]);
  return now;
}

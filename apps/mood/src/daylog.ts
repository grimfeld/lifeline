import { useMemo } from "react";
import { todayStr, type DayMark, type DaylogProvider } from "@lifeline/core";
import { useMoods } from "./data/repo";
import { APP_ID } from "./domain/types";
import { daylogMood, moodDayMarks } from "./domain/daylog";
import { SetMoodDialog } from "./components/SetMoodDialog";

/** The Daylog Contract for Mood: how the day felt (ADR 0044), and the Day's Mood as its day mark (ADR 0144). */
export const moodDaylog: DaylogProvider = {
  appId: APP_ID,
  useItems(date) {
    return daylogMood(useMoods(), date);
  },
  useDayMarks(from, to) {
    const moods = useMoods();
    const today = todayStr();
    return useMemo(() => {
      const out = new Map<string, DayMark>();
      // Each mark opens Mood's own "Set mood…" dialog on its date: the Journal never writes a Mood.
      for (const [date, mark] of moodDayMarks(moods, from, to, today)) out.set(date, { ...mark, open: { dialog: SetMoodDialog, initial: { date } } });
      return out;
    }, [moods, from, to, today]);
  },
};

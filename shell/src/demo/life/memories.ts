import { allEvents } from "@lifeline/app-calendar/src/data/repo";
import { PERSON_TYPE } from "@lifeline/core";
import { PEOPLE, PLACES, type LifeClock } from "../persona";
import { idOf, madeOn, run } from "./act";

const { aoife, marcus, priya } = PEOPLE;

/**
 * The moments Iris kept (ADR 0136), words only: a few from these weeks and one
 * from last year, so Remember has a past to draw on. Run once the People and
 * the Events are written, which their About links to.
 */
export async function seedMemories(c: LifeClock): Promise<void> {
  const memory = async (title: string, offset: number, about: string[], body: string) => {
    const id = await run("memories.add", { title, date: c.day(offset), about, body });
    if (!id) throw new Error("Demo life: memories.add made nothing");
    await madeOn(id, c.day(offset));
  };
  const person = (p: { name: string }) => idOf(PERSON_TYPE, p.name);
  // The visitor may have renamed or deleted it already: the agenda is on screen while this is written.
  const swim = (await allEvents()).find((e) => e.title === `Sea swim at ${PLACES.myrtleville.name}`);

  await memory(
    "Tea on the rocks",
    -2,
    swim ? [swim.id] : [],
    "Nobody could feel their hands enough to unscrew the flask. We passed it around like a puzzle until a stranger did it for us.",
  );
  await memory(
    "The orange overhang, finally",
    -3,
    [await person(marcus)],
    "A month of falling off the same hold, and then I just didn't. Marcus shouted so loudly the whole wall looked round.",
  );
  await memory(
    "Banana bread for a drill",
    -1,
    [await person(priya)],
    "Still warm, wrapped in a tea towel, one of the cats sitting beside it as if it had done the baking.",
  );
  await memory(
    "The night the last ferry didn't run",
    -400,
    [await person(aoife), await person(marcus)],
    "Chips on the pier, one coat between three, and Marcus explaining at length exactly why a ferry engineer couldn't fix it.",
  );
}

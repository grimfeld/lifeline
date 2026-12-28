import { EVENT_TYPE } from "@lifeline/app-calendar";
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
  const memory = async (title: string, offset: number, about: [type: string, title: string][], body: string) => {
    const ids: string[] = [];
    for (const [type, name] of about) ids.push(await idOf(type, name));
    const id = await run("memories.add", { title, date: c.day(offset), about: ids, body });
    if (id) await madeOn(id, c.day(offset));
  };

  await memory(
    "Tea on the rocks",
    -2,
    [[EVENT_TYPE, `Sea swim at ${PLACES.myrtleville.name}`]],
    "Nobody could feel their hands enough to unscrew the flask. We passed it around like a puzzle until a stranger did it for us.",
  );
  await memory(
    "The orange overhang, finally",
    -3,
    [[PERSON_TYPE, marcus.name]],
    "A month of falling off the same hold, and then I just didn't. Marcus shouted so loudly the whole wall looked round.",
  );
  await memory(
    "Banana bread for a drill",
    -1,
    [[PERSON_TYPE, priya.name]],
    "Still warm, wrapped in a tea towel, one of the cats sitting beside it as if it had done the baking.",
  );
  await memory(
    "The night the last ferry didn't run",
    -400,
    [
      [PERSON_TYPE, aoife.name],
      [PERSON_TYPE, marcus.name],
    ],
    "Chips on the pier, one coat between three, and Marcus explaining at length exactly why a ferry engineer couldn't fix it.",
  );
}

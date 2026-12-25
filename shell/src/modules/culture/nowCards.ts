import type { OverviewSlot } from "@lifeline/core";

/**
 * Now's default Cards (ADR 0066), for a Workspace that hasn't arranged them:
 * what is waiting, since the stage above shows what is in progress and today's
 * artwork (ADR 0140). The Cards for those can still be added.
 */
export const NOW_CARDS: OverviewSlot[] = [
  { cardId: "library.nightstand" },
  { cardId: "cinema.want" },
  { cardId: "discotheque.want" },
  { cardId: "arcade.want" },
];

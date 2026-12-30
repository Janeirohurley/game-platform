import { GAME_IDS } from "@/lib/games/registry";
import type { MatchFilters } from "./queries";
import type { readParams } from "./url-params";

export const OUTCOME_FILTERS = ["win", "loss", "draw"] as const;
export const DAY_FILTERS = ["1", "7", "30", "90"] as const;

/** The same filters for the page and its export. */
export function matchFilters({ text, oneOf }: Awaited<ReturnType<typeof readParams>>): MatchFilters {
  const days = oneOf("days", DAY_FILTERS);
  return {
    search: text("q"),
    game: oneOf("game", GAME_IDS),
    outcome: oneOf("outcome", OUTCOME_FILTERS),
    days: days && Number(days),
  };
}

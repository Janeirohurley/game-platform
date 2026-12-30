import { expect, test } from "bun:test";

import { controllerViewerConfig } from "@/lib/controller-config";
import { HOME_GAMES, HOME_SCREENS } from "@/lib/home-games";
import { getGameBySlug } from "@/lib/games/registry";

// The controller matches games, screens and palettes by index only.
test("every home game has its screen, its palette and a playable page", () => {
  const palettes = controllerViewerConfig.colorAnimation?.palettes ?? [];

  expect(HOME_GAMES.length).toBeLessThanOrEqual(6);
  expect(HOME_SCREENS).toHaveLength(HOME_GAMES.length);
  // Index 0 is the base shell, not a palette.
  expect(palettes).toHaveLength(HOME_GAMES.length - 1);

  for (const { slug } of HOME_GAMES) {
    expect(getGameBySlug(slug)?.playableOnline).toBe(true);
  }
});

test("player counts read naturally in French", () => {
  expect(HOME_GAMES.map((game) => game.players)).toEqual([
    "2 à 8 joueurs",
    "2 joueurs",
    "1 ou 2 joueurs",
    "2 joueurs",
    "2 à 10 joueurs",
    "2 joueurs",
  ]);
});

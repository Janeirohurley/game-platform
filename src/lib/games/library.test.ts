import { expect, test } from "bun:test";

import {
  availableFilters,
  boxColors,
  buildShelves,
  filterGames,
} from "@/lib/games/library";
import { listGames, type GameEntry } from "@/lib/games/registry";

const none = { query: "", category: null, mode: null };
const ids = (games: GameEntry[]) => games.map((game) => game.id);

const minimal: GameEntry = {
  id: "x",
  slug: "x",
  title: "Xylo",
  description: "",
  category: "Puzzle",
  minPlayers: 1,
  maxPlayers: 1,
  status: "coming-soon",
  playableOnline: false,
};

test("search ignores case and accents, and knows both names", () => {
  expect(ids(filterGames(listGames(), { ...none, query: " ECHECS " }))).toEqual([
    "chess",
  ]);
  expect(
    ids(filterGames(listGames(), { ...none, query: "checkers" })),
  ).toEqual(["checkers"]);
  expect(filterGames(listGames(), { ...none, query: "zzz" })).toEqual([]);
});

test("modes follow what each game really offers", () => {
  const mode = (id: "solo" | "shared" | "group") =>
    ids(filterGames(listGames(), { ...none, mode: id })).sort();

  expect(mode("solo")).toEqual(["checkers", "chess", "ikibuguzo", "ludo", "rally", "tetris"]);
  expect(mode("shared")).toEqual(["checkers", "chess", "ikibuguzo", "ludo"]);
  expect(mode("group")).toEqual(["ludo", "tetris"]);
});

test("no filter leads to an empty library", () => {
  const { categories, modes } = availableFilters([minimal]);

  expect(categories).toEqual(["Puzzle"]);
  expect(modes.map(({ id }) => id)).toEqual(["solo"]);
});

test("a bare registry entry gets a shelf and a color", () => {
  const shelves = buildShelves([minimal, ...listGames()], true);

  expect(shelves.at(-1)).toEqual({ title: "Réflexion", games: [minimal] });
  expect(boxColors(minimal).box).toMatch(/^#[0-9a-f]{6}$/);
  // Coming-soon games go last.
  expect(buildShelves([minimal, ...listGames()], false)[0].games.at(-1)).toBe(
    minimal,
  );
});

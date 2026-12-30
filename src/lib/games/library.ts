import {
  CATEGORY_LABELS,
  GAME_CATEGORIES,
  gameName,
  type GameCategory,
  type GameEntry,
} from "@/lib/games/registry";

/** From this many games, one shelf per category and filters. */
export const SHELVES_FROM = 8;

export type GameMode = "online" | "shared" | "solo" | "duo" | "group";

export interface LibraryFilters {
  query: string;
  category: GameCategory | null;
  mode: GameMode | null;
}

const MODES: ReadonlyArray<{
  id: GameMode;
  label: string;
  matches: (game: GameEntry) => boolean;
}> = [
  {
    id: "online",
    label: "En ligne",
    matches: (game) => game.status === "live" && game.playableOnline,
  },
  {
    id: "shared",
    label: "Même écran",
    matches: (game) => Boolean(game.localModes?.includes("shared")),
  },
  {
    id: "solo",
    label: "Seul",
    matches: (game) =>
      game.minPlayers === 1 || Boolean(game.localModes?.includes("solo")),
  },
  {
    id: "duo",
    label: "À deux",
    matches: (game) => game.minPlayers <= 2 && game.maxPlayers >= 2,
  },
  { id: "group", label: "En groupe", matches: (game) => game.maxPlayers > 2 },
];

/** Lower case, without accents: "echecs" finds "Échecs". */
function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();
}

/** Only the filters that match at least one game. */
export function availableFilters(games: readonly GameEntry[]) {
  return {
    categories: GAME_CATEGORIES.filter((category) =>
      games.some((game) => game.category === category),
    ),
    modes: MODES.filter((mode) => games.some(mode.matches)),
  };
}

export function filterGames(
  games: readonly GameEntry[],
  { query, category, mode }: LibraryFilters,
): GameEntry[] {
  const needle = normalize(query);
  const matchesMode = MODES.find(({ id }) => id === mode)?.matches;

  return games.filter(
    (game) =>
      (!category || game.category === category) &&
      (!matchesMode || matchesMode(game)) &&
      [
        gameName(game),
        game.title,
        game.description,
        CATEGORY_LABELS[game.category],
      ].some((text) => normalize(text).includes(needle)),
  );
}

export interface GameShelf {
  title: string;
  games: GameEntry[];
}

/** `byCategory` depends on the whole library, not on what is filtered. */
export function buildShelves(
  games: readonly GameEntry[],
  byCategory: boolean,
): GameShelf[] {
  // Playable games first; sort() keeps the registry order otherwise.
  const sorted = [...games].sort(
    (a, b) => Number(b.status === "live") - Number(a.status === "live"),
  );

  if (!byCategory) return [{ title: "Tous les jeux", games: sorted }];

  return GAME_CATEGORIES.map((category) => ({
    title: CATEGORY_LABELS[category],
    games: sorted.filter((game) => game.category === category),
  })).filter((shelf) => shelf.games.length > 0);
}

const BOX_COLORS = [
  "#0f7a43",
  "#a92318",
  "#8a2fc9",
  "#0e5a78",
  "#3a63cc",
  "#5b1a78",
  "#8f6a00",
];

/** Color of the box and of its text. */
export function boxColors(game: GameEntry): { box: string; ink: string } {
  const hash = [...game.id].reduce((sum, c) => sum + c.charCodeAt(0), 0);
  const box = game.color ?? BOX_COLORS[hash % BOX_COLORS.length];

  const [r, g, b] = [1, 3, 5].map((i) => parseInt(box.slice(i, i + 2), 16));
  const light = (r * 299 + g * 587 + b * 114) / 1000 > 160;

  return { box, ink: light ? "#14102b" : "#ffffff" };
}

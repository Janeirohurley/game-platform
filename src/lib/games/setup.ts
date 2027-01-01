import {
  playerCounts,
  type ChoiceValue,
  type GameEntry,
  type GameOption,
} from "@/lib/games/registry";
import { cleanEntry, type PaidStake } from "@/lib/games/paid";

/** Rules of "Prépare ta partie". Nothing here knows a particular game. */

export type WayId = "online" | "shared" | "solo";

export interface Way {
  id: WayId;
  label: string;
  counts: readonly number[];
  options: readonly GameOption[];
}

/** A local seat: a friend (no level) or a computer. Seat 0 is always you. */
export interface SeatChoice {
  name: string;
  level: ChoiceValue | null;
}

export interface WayChoices {
  options: Record<string, ChoiceValue>;
  /** Empty when the seats of this way cannot be changed. */
  seats: SeatChoice[];
  /** Online only, and never with computers around the table. */
  stake?: PaidStake;
}

export interface GameChoices {
  way: WayId;
  ways: Partial<Record<WayId, WayChoices>>;
}

/** `options` only holds what the registry entry of the game declares. */
export interface Launch extends WayChoices {
  way: WayId;
  players: number;
  bots: number;
}

export const MAX_NAME_LENGTH = 20;

const numbers = (values: readonly number[]) =>
  values.map((value) => ({ value }));

export function waysOf(game: GameEntry): Way[] {
  const { setup, localModes } = game;
  const ways: Way[] = [];

  const add = (
    id: WayId,
    label: string,
    counts: readonly number[],
    options: readonly GameOption[] = [],
  ) => {
    const largest = counts[counts.length - 1];
    const table: GameOption[] = [];

    if (counts.length > 1) {
      table.push({
        id: "players",
        label: "Joueurs",
        values: numbers(counts),
        // Four is the usual table, a duel stays the fastest one online.
        initial: id !== "online" && counts.includes(4) ? 4 : counts[0],
      });
    }
    if (id === "online" && game.supportsBots) {
      table.push({
        id: "bots",
        label: "Places tenues par l’ordinateur",
        values: numbers(Array.from({ length: largest }, (_, i) => i)),
        initial: 0,
      });
    }
    ways.push({ id, label, counts, options: [...table, ...options] });
  };

  if (game.playableOnline) {
    add("online", "En ligne", playerCounts(game), setup?.online);
  }
  if (localModes?.includes("shared")) {
    add("shared", "Même écran", playerCounts(game), setup?.shared);
  }
  if (localModes?.includes("solo")) {
    const counts = setup?.solo?.players ?? [1];
    add(
      "solo",
      counts[0] === 1 ? "Seul" : "Ordinateur",
      counts,
      setup?.solo?.options,
    );
  }
  return ways;
}

/** How to play without the server, on this device; null: no such way. */
export function deviceWay(game: GameEntry): { id: WayId; label: string } | null {
  const ways = waysOf(game);
  const solo = ways.find(({ id }) => id === "solo");
  if (solo) return { id: "solo", label: solo.counts[0] === 1 ? "Jouer seul" : "Jouer contre l’ordinateur" };
  return ways.some(({ id }) => id === "shared") ? { id: "shared", label: "Jouer sur le même écran" } : null;
}

/** The game opens at once when the page would offer no choice at all. */
export function hasSetup(game: GameEntry): boolean {
  const ways = waysOf(game);
  return (
    ways.length > 1 ||
    ways.some((way) => way.options.length > 0) ||
    Boolean(ways[0] && game.setup?.seatLevel && ways[0].id !== "online")
  );
}

export function playersOf(way: Way, choices: WayChoices): number {
  return Number(choices.options.players ?? way.counts[0]);
}

/** Values that make sense now: one seat of an online table stays yours. */
export function allowedValues(
  option: GameOption,
  way: Way,
  choices: WayChoices,
) {
  return option.id === "bots"
    ? option.values.filter(
        ({ value }) => Number(value) < playersOf(way, choices),
      )
    : option.values;
}

const record = (value: unknown): Record<string, unknown> =>
  typeof value === "object" && value !== null
    ? (value as Record<string, unknown>)
    : {};

/** Repairs one way: whatever the game does not offer takes its first value. */
export function cleanWay(game: GameEntry, way: Way, raw: unknown): WayChoices {
  const source = record(raw);
  const saved = record(source.options);
  const choices: WayChoices = { options: {}, seats: [] };

  // In order: "bots" depends on "players".
  for (const option of way.options) {
    const allowed = allowedValues(option, way, choices);
    const found = allowed.find(({ value }) => value === saved[option.id]);
    choices.options[option.id] =
      found?.value ??
      // Fewer players than computers: keep as many as possible.
      (option.id === "bots" && typeof saved.bots === "number" && saved.bots > 0
        ? allowed[allowed.length - 1].value
        : option.initial);
  }

  if (way.id === "online" && !choices.options.bots) {
    const stake = cleanEntry(source.stake, playersOf(way, choices));
    if (stake) choices.stake = stake;
  }

  const seatLevel = game.setup?.seatLevel;
  if (seatLevel && way.id !== "online") {
    const seats = Array.isArray(source.seats) ? source.seats : [];
    const largest = way.counts[way.counts.length - 1];

    // Every seat of the largest table, so that a smaller one forgets nobody.
    choices.seats = Array.from({ length: largest }, (_, index) => {
      const seat = record(seats[index]);
      const known = seatLevel.values.some(({ value }) => value === seat.level);
      const fallback = way.id === "solo" ? seatLevel.initial : null;

      return {
        name:
          typeof seat.name === "string"
            ? seat.name.slice(0, MAX_NAME_LENGTH)
            : "",
        level:
          index === 0
            ? null
            : known || seat.level === null
              ? (seat.level as ChoiceValue | null)
              : fallback,
      };
    });
  }
  return choices;
}

/** What the browser remembers, or the first choices of the game. */
export function cleanChoices(game: GameEntry, raw: string | null): GameChoices {
  let saved: Record<string, unknown> = {};
  try {
    saved = record(JSON.parse(raw ?? "null"));
  } catch {
    // Unreadable: start again from the first choices.
  }

  const ways = waysOf(game);
  const savedWays = record(saved.ways);
  return {
    way: (ways.find(({ id }) => id === saved.way) ?? ways[0]).id,
    ways: Object.fromEntries(
      ways.map((way) => [way.id, cleanWay(game, way, savedWays[way.id])]),
    ),
  };
}

export function toLaunch(way: Way, choices: WayChoices): Launch {
  const total = playersOf(way, choices);
  const options = { ...choices.options };
  const bots = Number(options.bots ?? 0);
  delete options.players;
  delete options.bots;

  return {
    way: way.id,
    players: total,
    bots,
    options,
    seats: choices.seats.slice(0, total),
    ...(choices.stake && { stake: choices.stake }),
  };
}

export interface SeatView {
  index: number;
  kind: "you" | "friend" | "computer" | "free";
  name: string;
  detail: string;
  color: string;
}

const COLORS = [
  "#f6b71c",
  "#e23a2b",
  "#1f7fe0",
  "#12a35a",
  "#f07f13",
  "#9a3fd0",
  "#17b3c1",
  "#e8579a",
  "#8fbf1f",
  "#a86a3d",
];

/** The seats around the table, starting with yours and turning clockwise. */
export function seatViews(
  game: GameEntry,
  way: Way,
  choices: WayChoices,
): SeatView[] {
  const { options, seats } = choices;
  const { setup } = game;
  const players = playersOf(way, choices);
  const mine = Number(options.color ?? 0) % players;

  const levelOption =
    setup?.seatLevel ?? way.options.find(({ id }) => id === "level");
  const levelLabel = (level: ChoiceValue | null | undefined) =>
    levelOption?.values.find(({ value }) => value === level)?.label ?? "";

  return Array.from({ length: players }, (_, turn) => {
    const index = (mine + turn) % players;
    const seat = setup?.seats?.[index];
    const color = seat?.color ?? COLORS[index % COLORS.length];
    const colorName = seat?.name ?? "";
    const base = { index, color };

    if (turn === 0) {
      return { ...base, kind: "you", name: "Toi", detail: colorName };
    }
    if (way.id === "online") {
      return turn <= Number(options.bots ?? 0)
        ? { ...base, kind: "computer", name: "Ordinateur", detail: colorName }
        : { ...base, kind: "free", name: "Libre", detail: "" };
    }

    const level = seats[index]?.level;
    if (seats.length ? level !== null : way.id === "solo") {
      return {
        ...base,
        kind: "computer",
        name: "Ordinateur",
        detail: levelLabel(seats.length ? level : options.level) || colorName,
      };
    }
    return {
      ...base,
      kind: "friend",
      name: seats[index]?.name.trim() || "Un ami",
      detail: colorName,
    };
  });
}

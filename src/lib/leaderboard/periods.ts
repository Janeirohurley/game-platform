import { GAME_IDS, isGameId, type GameId } from "@/lib/games/registry";

export const PERIODS = ["jour", "semaine", "mois"] as const;
export type Period = (typeof PERIODS)[number];

/** The days of the leaderboard are the days of Burundi, wherever the server or the reader is. */
export const TIME_ZONE = "Africa/Bujumbura";
/** Burundi is two hours ahead of UTC all year long. */
const OFFSET = 2 * 60 * 60 * 1000;
const DAY = 24 * 60 * 60 * 1000;

/** The first moment of the day, in Burundi. */
export const dayStart = (at: number) => Math.floor((at + OFFSET) / DAY) * DAY - OFFSET;

/** From `start` included to `end` excluded. */
export function rangeOf(period: Period, at: number): { start: number; end: number } {
  const day = dayStart(at);
  if (period === "jour") return { start: day, end: day + DAY };

  const local = new Date(day + OFFSET);
  if (period === "semaine") {
    const start = day - ((local.getUTCDay() + 6) % 7) * DAY;
    return { start, end: start + 7 * DAY };
  }
  const month = (add: number) =>
    Date.UTC(local.getUTCFullYear(), local.getUTCMonth() + add, 1) - OFFSET;
  return { start: month(0), end: month(1) };
}

/** « 2026-12-28 », the day in Burundi. */
const dateKey = (at: number) => new Date(at + OFFSET).toISOString().slice(0, 10);

function parseDate(text: string): number | null {
  if (!/^20\d\d-\d\d-\d\d$/.test(text)) return null;
  const at = Date.parse(`${text}T00:00:00Z`) - OFFSET;
  // « 2026-02-31 » would become a day of March.
  return !Number.isNaN(at) && dateKey(at) === text ? at : null;
}

export interface Choice {
  period: Period;
  game: GameId | null;
  start: number;
  end: number;
  /** False for a period which is over. */
  current: boolean;
  /** How many times « Voir plus » was asked. */
  more: number;
}

type Params = Record<string, string | string[] | undefined>;

/** What the address asks for. Anything unknown, or a day to come, opens this week. */
export function readChoice(params: Params, now: number): Choice {
  const period = params.periode ?? "semaine";
  const game = params.jeu ?? null;
  const date = params.date === undefined ? now : typeof params.date === "string" ? parseDate(params.date) : null;
  const more = /^\d{1,3}$/.test(String(params.plus)) ? Number(params.plus) : 0;

  const known =
    (PERIODS as readonly unknown[]).includes(period) &&
    (game === null || (typeof game === "string" && isGameId(game))) &&
    date !== null &&
    date <= now;
  if (!known) return { period: "semaine", game: null, ...rangeOf("semaine", now), current: true, more: 0 };

  const range = rangeOf(period as Period, date);
  return { period: period as Period, game: game as GameId | null, ...range, current: now < range.end, more };
}

/** The address of a choice; what is usual is left out. */
export function choiceHref(choice: Pick<Choice, "period" | "game"> & { date?: number; more?: number }): string {
  const query = new URLSearchParams();
  if (choice.period !== "semaine") query.set("periode", choice.period);
  if (choice.game) query.set("jeu", choice.game);
  if (choice.date !== undefined) query.set("date", dateKey(choice.date));
  if (choice.more) query.set("plus", String(choice.more));
  return `/leaderboard${query.size ? `?${query}` : ""}`;
}

/** The order of the filter. A new game of the registry comes at the end by itself. */
export const GAME_ORDER: GameId[] = [
  ...new Set<GameId>(["ludo", "chess", "checkers", "tetris", "rally", ...GAME_IDS]),
];

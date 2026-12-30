import type { StockfishOptions } from "./engine/stockfish-engine";

export type ChessLevel = "chill" | "club" | "pro";

/** The same names as in Rally (`registry.ts`). */
export const LEVELS: Record<
  ChessLevel,
  { name: string; engine: StockfishOptions; /** Share of moves played at random. */ random: number }
> = {
  chill: { name: "Tranquille", engine: { skill: 0, depth: 1 }, random: 0.3 },
  club: { name: "Club", engine: { skill: 0, depth: 3 }, random: 0 },
  pro: { name: "Pro", engine: { skill: 10, movetime: 900 }, random: 0 },
};

/** An older launch has no level. */
export const levelOf = (value: unknown): ChessLevel =>
  value === "chill" || value === "pro" ? value : "club";

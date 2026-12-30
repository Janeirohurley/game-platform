import {
  movesOf,
  playTurn,
  total,
  type Move,
  type Pits,
  type Rules,
} from "./engine";

export const LEVELS = {
  tranquille: "Tranquille",
  club: "Club",
  pro: "Pro",
} as const;
export type Level = keyof typeof LEVELS;

export const levelOf = (value: unknown): Level =>
  typeof value === "string" && value in LEVELS ? (value as Level) : "club";

/**
 * The computer sees the board, never how the other prepares.
 *   tranquille: one move out of two by chance, else the largest capture
 *   club: the largest capture
 *   pro: the largest capture, minus what the other can take back
 */
export function chooseMove(
  mine: Pits,
  other: Pits,
  rules: Rules,
  level: Level,
  random: () => number = Math.random,
): Move | null {
  const moves = movesOf(mine, rules);
  if (!moves.length) return null;
  if (level === "tranquille" && random() < 0.5) {
    return moves[Math.floor(random() * moves.length)];
  }
  let best = moves[0];
  let highest = -Infinity;
  for (const move of moves) {
    const turn = playTurn(mine, other, move, rules);
    let value = total(turn.other) === 0 ? 999 : turn.captured;
    if (level === "pro" && value < 999) {
      value -= Math.max(
        0,
        ...movesOf(turn.other, rules).map(
          (reply) => playTurn(turn.other, turn.mine, reply, rules).captured,
        ),
      );
    }
    // Between equal moves, not always the same.
    value += random() * 0.01;
    if (value > highest) {
      highest = value;
      best = move;
    }
  }
  return best;
}

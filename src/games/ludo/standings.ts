import type { Player } from "./types/game";
import { progressForPieces } from "./utils/progress";

export interface Standing {
  player: Player;
  /** The same for two players at the same point. */
  rank: number;
  percent: number;
}

/** Who is ahead: the places already won, then the way made by the four pawns. */
export function standingsOf(
  players: readonly Player[],
  playerCount: number,
  /** Places given by the server, by player id. */
  places: Record<string, number> = {},
): Standing[] {
  const rows = players.map((player) => ({
    player,
    place: places[player.id] || 99,
    percent: progressForPieces(player.pieces, playerCount),
  }));
  type Row = (typeof rows)[number];
  const before = (a: Row, b: Row) => a.place - b.place || b.percent - a.percent;

  return [...rows].sort(before).map((row) => ({
    player: row.player,
    percent: row.percent,
    rank: 1 + rows.filter((other) => before(other, row) < 0).length,
  }));
}

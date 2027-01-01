import type { LudoColor } from "./data/track";
import type { Player } from "./types/game";
import { getArmBaseCenter, getTrack } from "./utils/positionUtils";

/** One cell of `data/track.ts`: the drawings count in cells. */
const CELL = 0.84;
/** In the picture, the four places of a base are nearer to its centre. */
const BASE_SCALE = { classic: 1.04 / (41.7 / 36), hex: 0.86 };

export interface Spot {
  x: number;
  z: number;
}

/** Where a pawn stands on the picture, in cells from the centre. */
export function spotOf(
  position: number,
  color: LudoColor,
  index: number,
  playerCount: number,
): Spot {
  const track = getTrack(playerCount);
  const cells = ({ x, z }: Spot) => ({ x: x / CELL, z: z / CELL });
  if (position >= track.finishedPosition) return { x: 0, z: 0 };
  if (position >= 0) return cells(track.pathOf(color)[position]);

  const arm = track.arms.find(({ seat }) => seat?.color === color)!;
  const centre = getArmBaseCenter(arm);
  const place = arm.base[index % arm.base.length];
  const scale = BASE_SCALE[track.shape];
  return cells({
    x: centre.x + (place.x - centre.x) * scale,
    z: centre.z + (place.z - centre.z) * scale,
  });
}

/** The places around each board, clockwise, by its number of arms: top left… */
const AROUND: Record<number, readonly string[]> = {
  4: ["hg", "hd", "bd", "bg"],
  6: ["hd", "d", "bd", "bg", "g", "hg"],
  8: ["hd", "d1", "d2", "bd", "bg", "g1", "g2", "hg"],
};
export const cornersOf = (playerCount: number) =>
  AROUND[getTrack(playerCount).arms.length];

const armOf = (seat: number, playerCount: number) =>
  getTrack(playerCount).arms.findIndex((arm) => arm.seat?.seat === seat);

/**
 * By how many arms the board turns, clockwise, for this seat to have its base
 * at the bottom right. Without a seat (someone watching, or several people on
 * one device) it does not turn. Only the drawing turns, never a position.
 */
export function turnsFor(seat: number | undefined, playerCount: number): number {
  const arm = seat === undefined ? -1 : armOf(seat, playerCount);
  if (arm < 0) return 0;
  const corners = cornersOf(playerCount);
  return (corners.indexOf("bd") - arm + corners.length) % corners.length;
}

/** Where each seat has its base once the board has turned. */
export function placesOf(playerCount: number, turns: number): string[] {
  const corners = cornersOf(playerCount);
  return getTrack(playerCount).seats.map(
    ({ seat }) => corners[(armOf(seat, playerCount) + turns) % corners.length],
  );
}

/** The angle of the turned board, in radians. */
export const angleOf = (turns: number, playerCount: number) =>
  (turns * 2 * Math.PI) / cornersOf(playerCount).length;

export function turned({ x, z }: Spot, angle: number): Spot {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return { x: x * cos - z * sin, z: x * sin + z * cos };
}

/** Side by side when a cell is shared; on two rows from three pawns. */
export function shiftOf(rank: number, count: number): Spot {
  if (count < 2) return { x: 0, z: 0 };
  return {
    x: rank % 2 ? 0.23 : -0.23,
    z: count < 3 ? 0 : rank < 2 ? -0.2 : 0.2,
  };
}

/** Position of every pawn, by its id. */
export type Positions = Record<string, number>;

/** In the sack of somebody, off the board. The rules say -1, with the colour of who keeps it. */
export const JAILED = -2;

export const positionsOf = (players: readonly Player[]): Positions =>
  Object.fromEntries(
    players.flatMap(({ pieces }) => pieces.map(({ id, position, jailedBy }) => [id, jailedBy ? JAILED : position]),
    ),
  );

export interface Walk {
  player: string;
  piece: string;
  /** -1: its base; JAILED: a jail. */
  from: number;
  /** The cells still to step on. */
  path: number[];
  /** Pawns that go back once it has arrived. */
  taken: string[];
  six: boolean;
}

/**
 * The move that leads from one state to the next, or null when it is not one
 * move: a new game, a return after a cut, a seat taken over.
 */
export function walkBetween(
  before: Positions,
  players: readonly Player[],
): Walk | null {
  let walk: Walk | null = null;
  const taken: string[] = [];

  for (const player of players) {
    for (const { id, position, jailedBy } of player.pieces) {
      const to = jailedBy ? JAILED : position;
      const from = before[id];
      if (from === undefined) return null;
      if (from === to) continue;
      if (to < 0 && from >= 0) {
        taken.push(id);
        continue;
      }
      const steps = to - from;
      if (walk || steps < 1 || steps > 6 || (from < 0 && steps > 1)) return null;
      walk = {
        player: player.id,
        piece: id,
        from,
        path: Array.from({ length: steps }, (_, step) => from + step + 1),
        taken,
        six: from < 0 || steps === 6,
      };
    }
  }
  return walk;
}

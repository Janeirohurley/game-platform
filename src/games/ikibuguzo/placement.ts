import { isFront, type Side } from "./engine";

/**
 * Where everything goes, in `--u`: the distance between two pits. The pictures
 * of the board are drawn with these numbers: do not round them.
 */
export interface Shape {
  name: "tall" | "wide";
  width: number;
  middle: number;
  /** The four rows, from the top. */
  rows: readonly [number, number, number, number];
  /** How far the pebbles spread in a pit. */
  spread: readonly [number, number];
}

/** Long pits for a finger, on a phone held upright. */
export const TALL: Shape = {
  name: "tall",
  width: 8.52,
  middle: 3.2357,
  rows: [-2.3638, -0.9258, 0.9258, 2.3638],
  spread: [0.23, 0.35],
};
export const WIDE: Shape = {
  name: "wide",
  width: 9.12,
  middle: 2.6065,
  rows: [-1.892, -0.7685, 0.7685, 1.892],
  spread: [0.23, 0.25],
};
/** The same words as in `ikibuguzo.module.css`. */
export const WIDE_QUERY =
  "(min-width: 1024px) and (min-height: 521px), (orientation: landscape) and (max-height: 520px)";

/** The places in a pit: the bottom, then layers that rise. */
const PLACES: readonly (readonly [number, number, number])[] = [
  [-0.35, 0.3, 0], [0.62, 0.02, 0], [-0.12, -0.72, 0], [0.3, 0.9, 0], [-1, -0.25, 0],
  [0.88, -0.85, 0], [-0.85, 0.95, 0], [1, 0.8, 0], [-0.95, -1, 0],
  [-0.42, -0.4, 0.13], [0.4, 0.42, 0.13], [0.45, -0.5, 0.13], [-0.5, 0.55, 0.13],
  [0, 0, 0.15], [0.85, 0, 0.13], [-0.2, -0.15, 0.26], [0.35, 0.15, 0.26],
  [-0.05, 0.5, 0.26], [0.25, -0.5, 0.26], [-0.55, 0.2, 0.26], [0.05, 0.1, 0.38],
  [-0.35, -0.25, 0.37], [0.4, 0.25, 0.37], [0.1, -0.35, 0.46],
];

export interface Spot {
  x: number;
  y: number;
}

/** The middle of a pit. `row`: from 0 at the top to 3 at the bottom. */
export function pitSpot(side: Side, pit: number, near: Side, shape: Shape): Spot & { row: number } {
  const front = isFront(pit);
  const mine = side === near;
  const column = mine ? (front ? 15 - pit : pit) : front ? pit - 8 : 7 - pit;
  const row = mine ? (front ? 2 : 3) : front ? 1 : 0;
  return { x: (shape.width - 8) / 2 + column + 0.5, y: shape.middle + shape.rows[row], row };
}

/** The `rank`-th pebble of a pit. */
export function pebbleSpot(
  spot: ReturnType<typeof pitSpot>,
  side: Side,
  pit: number,
  rank: number,
  shape: Shape,
): Spot & { z: number } {
  const [x, y, layer] = PLACES[rank < 24 ? rank : 15 + (rank % 9)];
  const mirror = (pit * 7 + side) % 2 ? -1 : 1;
  const height = rank < 24 ? layer : 0.46 + (rank - 24) * 0.012;
  return {
    x: spot.x + x * mirror * shape.spread[0],
    y: spot.y + 0.03 + y * shape.spread[1] - height,
    z: 2 + spot.row * 10 + Math.min(8, Math.trunc(layer * 10)),
  };
}

/** The pebbles in the hand, over their pit. */
export function handSpot(spot: Spot, rank: number): Spot {
  const turn = rank * 2.4;
  const reach = Math.min(0.3, 0.1275 * Math.sqrt(rank));
  return {
    x: spot.x + Math.cos(turn) * reach,
    y: spot.y - 0.42 + Math.sin(turn) * reach * 0.7,
  };
}

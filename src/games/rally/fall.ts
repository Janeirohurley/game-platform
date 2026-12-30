import { TABLE } from "./engine/constants";
import type { Ball, Side } from "./engine/types";

/**
 * What the ball does after the point. The engine stops it as soon as the point
 * is given; here it ends its course, falls and bounces on the floor. Only
 * drawing: no score, reason or delay depends on it.
 */
const { gravity: G, ballRadius: R, top: TOP, halfWidth: HALF_X, halfLength: HALF_Z } = TABLE;
const ON_TABLE = TOP + R;
const NET_X = 2.46;
const NET_Y = TOP + TABLE.netHeight;
/** The violet panels of the hall. */
const WALL_X = 5.79 - R;
const WALL_Z = 8.25 - R;
/** The delay of the engine before the next serve. */
const NEXT_SERVE = 1.45;

export type Spot = { x: number; y: number; z: number };

export interface Fall {
  ball: Ball;
  time: number;
  /** A bounce that has not been drawn yet. */
  bounce: Spot | null;
  net: boolean;
  /** -1: it ends on the far side, 1: on the reader's. */
  side: 1 | -1;
  dragX: number;
  dragZ: number;
}

const overTable = (b: Spot) => Math.abs(b.x) <= HALF_X && Math.abs(b.z) <= HALF_Z;

export function startFall({
  ball,
  winner,
  reason,
  near = 1,
  floor,
  aside,
}: {
  /** Its place, and its real speed. */
  ball: Ball;
  winner: Side;
  reason: string;
  /** 1 when side 0 is near the reader, -1 when the view is turned. */
  near?: 1 | -1;
  /** How far the floor is seen (`frameCourt`). */
  floor: number;
  aside: number;
}): Fall {
  const b = { ...ball };
  const net = reason === "Into the net";
  if (net) {
    // It stays on the side of who hit it.
    const side = winner === 0 ? -1 : 1;
    if (b.z * side < R) b.z = side * R;
    b.vz = -side * Math.abs(b.vz);
    b.y = Math.max(b.y, ON_TABLE);
  }
  if (overTable(b) && b.y < ON_TABLE && b.y > TOP - 0.2) {
    b.y = ON_TABLE;
    b.vy = Math.abs(b.vy) * TABLE.restitution;
  }
  // A ball going up comes down sooner, so that its bounce is seen.
  if (!overTable(b)) b.vy = Math.min(b.vy, b.vy * 0.5);

  // The air slows it: it stops before leaving what is seen.
  const drag = (v: number, left: number) =>
    Math.max(0.4, Math.abs(v) / Math.max(0.3, left));
  return {
    ball: b,
    time: 0,
    bounce: null,
    net,
    side: b.z * near < 0 ? -1 : 1,
    dragZ: drag(b.vz, (Math.sign(b.vz) === near ? floor : 7.7) - b.z * Math.sign(b.vz)),
    dragX: drag(b.vx, aside - b.x * Math.sign(b.vx)),
  };
}

export function stepFall(f: Fall, dt: number) {
  const b = f.ball;
  const before = { y: b.y, z: b.z };
  f.time += dt;
  b.vx *= Math.exp(-f.dragX * dt);
  b.vz *= Math.exp(-f.dragZ * dt);
  b.vy -= G * dt;
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  b.z += b.vz * dt;

  // The net
  if (before.z >= R !== b.z >= R || before.z <= -R !== b.z <= -R) {
    const side = before.z > 0 ? 1 : -1;
    if (
      b.z * side < R &&
      b.vz * side < 0 &&
      Math.abs(b.x) < NET_X &&
      b.y > TOP - 0.2 &&
      (f.net || b.y < NET_Y + R)
    ) {
      b.z = side * R;
      b.vz *= -0.12;
      b.vx *= 0.35;
      b.vy = Math.min(b.vy, 0) * 0.3;
      f.net = false;
    }
  }

  if (overTable(b) && before.y >= ON_TABLE - 1e-6) {
    if (b.y < ON_TABLE) {
      b.y = ON_TABLE;
      const weak = f.time > 0.05 && Math.abs(b.vy) < 1.8;
      rebound(f, weak ? 0.5 : TABLE.restitution, 0.9, TOP);
    }
  } else if (b.y < ON_TABLE - 0.03) {
    // The edge of the table: it slides out, never in.
    const inX = HALF_X + 0.03 + R - Math.abs(b.x);
    const inZ = HALF_Z + 0.03 + R - Math.abs(b.z);
    if (inX > 0 && inZ > 0) {
      if (inX < inZ) {
        const side = Math.sign(b.x);
        b.x += side * Math.min(inX, 3 * dt);
        b.vx = side * Math.max(0.5, Math.abs(b.vx) * 0.4);
      } else {
        const side = Math.sign(b.z);
        b.z += side * Math.min(inZ, 3 * dt);
        b.vz = side * Math.max(0.5, Math.abs(b.vz) * 0.4);
      }
    }
  }

  if (b.y < R) {
    b.y = R;
    rebound(f, 0.62, 0.75, 0);
  }
  if (Math.abs(b.x) > WALL_X) {
    b.x = Math.sign(b.x) * WALL_X;
    b.vx *= -0.4;
  }
  if (Math.abs(b.z) > WALL_Z) {
    b.z = Math.sign(b.z) * WALL_Z;
    b.vz *= -0.4;
  }
}

function rebound(f: Fall, keeps: number, slides: number, y: number) {
  const b = f.ball;
  const force = Math.abs(b.vy);
  b.vx *= slides;
  b.vz *= slides;
  // Too weak: it rolls.
  b.vy = force < 0.6 ? 0 : force * keeps;
  if (force >= 0.6) f.bounce = { x: b.x, y, z: b.z };
}

/** The far edge of the table and the far paddle hide what is behind them. */
export function layerOf(b: Spot): "front" | "behind" | "table" {
  if (b.z > TABLE.paddleZ) return "front";
  const under = b.y < TOP && Math.abs(b.z) <= TABLE.paddleZ && b.z < HALF_Z + 0.03;
  return b.z < -TABLE.paddleZ || under ? "behind" : "table";
}

/** It fades just before it is back in the hand of who serves. */
export const fallOpacity = (f: Fall) =>
  Math.max(0, Math.min(1, (NEXT_SERVE - f.time) / 0.2));

/**
 * Online, the server sends where the ball is, not its speed: measured on the
 * last places received, oldest first, `t` in seconds.
 */
export function measureSpeed(places: (Spot & { t: number })[]) {
  const p = places.slice(-4);
  if (p.length < 2) return { vx: 0, vy: 0, vz: 0 };
  const first = p[0];
  const last = p[p.length - 1];
  // The height changes fast: only the last step, and the fall since its middle.
  const previous = p[p.length - 2];
  const d = Math.max(0.01, last.t - first.t);
  const h = Math.max(0.01, last.t - previous.t);
  const within = (v: number, max: number) => Math.max(-max, Math.min(max, v));
  return {
    vx: within((last.x - first.x) / d, 5),
    vz: within((last.z - first.z) / d, 11),
    vy: within((last.y - previous.y) / h - (G * h) / 2, 6),
  };
}

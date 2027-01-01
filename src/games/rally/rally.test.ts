import { describe, expect, test } from "bun:test";

import { CAMERAS, frameCourt, glide, project } from "./court";
import { Effects } from "./effects";
import { FIXED_STEP_SECONDS as STEP, TABLE } from "./engine/constants";
import { RallyMatch } from "./engine/rally-match";
import { layerOf, measureSpeed, startFall, stepFall } from "./fall";

const seeded = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};

describe("the court on the picture", () => {
  test("the table and the paddles fit, and the picture covers the screen", () => {
    for (const [width, height, top, bottom] of [
      [320, 568, 160, 100],
      [390, 844, 180, 120],
      [768, 1024, 150, 146],
      [844, 390, 0, 0],
      [1366, 650, 100, 92],
      [1920, 1080, 100, 92],
    ]) {
      const view = frameCourt(width, height, { left: 0, top, width, height: height - top - bottom });
      const { camera: v, scale, x, y } = view;
      expect(x).toBeLessThanOrEqual(0);
      expect(y).toBeLessThanOrEqual(0);
      expect(x + v.W * scale).toBeGreaterThanOrEqual(width - 0.01);
      expect(y + v.H * scale).toBeGreaterThanOrEqual(height - 0.01);
      for (const side of [-1, 1]) {
        const corner = project(v, side * TABLE.halfWidth, TABLE.top, TABLE.halfLength);
        expect(x + corner.x * scale).toBeGreaterThanOrEqual(0);
        expect(x + corner.x * scale).toBeLessThanOrEqual(width);
        expect(y + corner.y * scale).toBeLessThanOrEqual(height - bottom);
      }
    }
  });

  test("the paddle of the other side is never under the voice bar nor out of the screen", () => {
    for (const [width, height, top, bottom] of [
      [320, 568, 189, 96],
      [390, 844, 217, 120],
      // The chat is open
      [320, 568, 189, 286],
      [390, 844, 217, 373],
      [844, 390, 56, 0],
    ]) {
      const { camera: v, scale, y } = frameCourt(width, height, { left: 0, top, width, height: height - top - bottom });
      const far = project(v, 0, 1.5 - 0.26 * v.cos, -TABLE.paddleZ + 0.26 * v.sin);
      expect(y + (far.y - 0.85 * far.k) * scale).toBeGreaterThanOrEqual(top);
    }
  });

  test("the centre of the hall is in the middle, and near things are bigger", () => {
    const v = CAMERAS.haut;
    expect(project(v, 0, 1, 0).x).toBe(500);
    expect(project(v, 0, 1, 4).k).toBeGreaterThan(project(v, 0, 1, -4).k);
    expect(glide(195, 390)).toBeCloseTo(4.4);
  });
});

test("after each point the ball falls, bounces and never crosses the table", () => {
  let points = 0;
  const effects = new Effects();
  const match: RallyMatch = new RallyMatch({
    random: seeded(7),
    level: "chill",
    onEvent: (event) => {
      if (event.type === "serve") effects.serve();
      if (event.type !== "point") return;
      points += 1;
      const { ball } = match;
      effects.point({ ...ball, vx: ball.vx * 4, vz: ball.vz * 4 }, event.side, event.reason);
    },
  });
  match.start("chill");
  let lowest = Infinity;
  let watched = 0;
  for (let i = 0; i < 120 * 400 && match.state !== "over"; i++) {
    if (match.state === "ready") match.playerServe();
    match.setTarget(match.predictX(TABLE.paddleZ) + (i % 1500 > 1100 ? 1.5 : 0));
    match.step(STEP);
    effects.step(STEP, match.state, match.ball);
    const fallen = effects.fall?.ball;
    if (match.state === "point" && fallen) {
      lowest = Math.min(lowest, fallen.y);
      expect(fallen.y).toBeGreaterThanOrEqual(TABLE.ballRadius);
      const inside = Math.abs(fallen.x) < 2.2 && Math.abs(fallen.z) < 3.9;
      if (inside) expect(fallen.y).toBeGreaterThan(TABLE.top - 0.2);
    }
    if (match.state === "ready") {
      expect(effects.fall).toBeNull();
      if (lowest < Infinity) {
        watched += 1;
        expect(lowest).toBeLessThan(TABLE.top);
      }
      lowest = Infinity;
    }
  }
  expect(watched).toBeGreaterThan(5);
  expect(points - watched).toBeLessThanOrEqual(1);
});

test("a ball in the net stays on the side of who hit it", () => {
  const fall = startFall({
    ball: { x: 0.5, y: 1.1, z: -0.05, vx: 0, vy: -1, vz: -7 },
    winner: 1,
    reason: "Into the net",
    floor: 5.8,
    aside: 3,
  });
  for (let i = 0; i < 240; i++) {
    stepFall(fall, STEP);
    expect(fall.ball.z).toBeGreaterThan(0);
  }
  expect(fall.side).toBe(1);
});

test("the end waits for the last ball, unless nobody saw the point", () => {
  const seen = new Effects();
  const ball = { x: 0, y: 1.2, z: 4.6, vx: 0, vy: 0, vz: 7 };
  seen.point(ball, 1, "Clean winner");
  expect(seen.settled()).toBe(false);
  for (let i = 0; i < 120 * 1.7; i++) seen.step(STEP, "over", ball);
  expect(seen.settled()).toBe(true);

  const reloaded = new Effects();
  for (let i = 0; i < 120; i++) reloaded.step(STEP, "point", ball);
  expect(reloaded.fall!.ball.y).toBeLessThan(0.7);
  expect(reloaded.settled()).toBe(true);
});

test("a pause holds the falling ball", () => {
  const effects = new Effects();
  effects.point({ x: 0, y: 1.2, z: 4.6, vx: 0, vy: 0, vz: 7 }, 1, "Clean winner");
  effects.step(STEP, "paused", { x: 0, y: 0, z: 0 });
  expect(effects.fall!.time).toBe(0);
});

test("the speed is measured on the places received", () => {
  const at = (t: number) => ({ x: 2 * t, y: 1.5 + t - 4.9 * t * t, z: -6 * t, t });
  const speed = measureSpeed([0, 1, 2, 3, 4].map((i) => at(i / 30)));
  expect(speed.vx).toBeCloseTo(2);
  expect(speed.vz).toBeCloseTo(-6);
  expect(speed.vy).toBeCloseTo(1 - 9.8 * (4 / 30), 1);
  expect(measureSpeed([])).toEqual({ vx: 0, vy: 0, vz: 0 });
  expect(layerOf({ x: 0, y: 1, z: 5 })).toBe("front");
  expect(layerOf({ x: 0, y: 1, z: -5 })).toBe("behind");
});

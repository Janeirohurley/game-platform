import { beforeAll, describe, expect, it } from "bun:test";
import { createHash } from "node:crypto";
import RAPIER from "@dimforge/rapier3d-deterministic-compat";

import {
  faceUp,
  packThrow,
  PHYSICS,
  throwDice,
  unpackThrow,
} from "./dice-physics";
import { spotOf } from "../pieces";
import { getTrack } from "../utils/positionUtils";

/** Always the same numbers, for the same throws. */
const seeded = (seed: number) => () =>
  (seed = (seed * 48271) % 2147483647) / 2147483647;
const toss = (power: number, sides: number, random: () => number) =>
  throwDice(RAPIER, { power, sides, corner: { x: 0.6, z: 0.8 }, random });

/** [players, seat, position, pawn, x, z]: the same list in the other repository. */
const DRAWN = [
  [4, 0, 0, 0, -6, -1], [4, 1, 13, 1, 6, 1], [4, 2, 53, 0, 4, 0], [4, 3, -1, 1, -5.54, 5.54], [2, 1, -1, 0, 3.46, 3.46],
  [6, 0, -1, 2, 3.334, -5.775], [6, 2, 40, 0, -5.443, -4.297], [6, 5, 80, 3, -4.211, -2.431],
  [8, 0, 103, 0, 0, -9.2], [8, 3, 20, 0, -4.384, 5.798], [8, 7, -1, 3, -4.564, -8.186],
] as const;
/** Around the base of who throws. */
const PAWNS = [[-5.54, -5.54], [-5.54, -3.46], [-3.46, -5.54], [-3.46, -3.46], [1, 2], [0, 1], [-1, 0]].map(([x, z]) => ({ x, z }));
const among = (random: () => number, pawns = PAWNS) =>
  throwDice(RAPIER, { power: random(), sides: 4, corner: { x: -0.6, z: -0.8 }, pawns, random });

describe("The throw of the die", () => {
  beforeAll(() => RAPIER.init());

  it("gives the same throw here and in the other repository", () => {
    const hash = createHash("sha256");
    const random = seeded(12345);
    for (let i = 0; i < 120; i += 1) {
      hash.update(JSON.stringify(packThrow(toss((i % 11) / 10, [4, 6, 8][i % 3], random))));
    }
    // The same words in the other test: an online throw and a local one never differ.
    expect(hash.digest("hex").slice(0, 24)).toBe("e41ebb57bd3fda8465fecd67");
  });

  it("every face comes as often, and the number is the one on top", () => {
    const random = seeded(7);
    const faces = [0, 0, 0, 0, 0, 0];
    for (let i = 0; i < 300; i += 1) {
      const { value, why, poses, seconds } = toss((i % 6) / 5, 4, random);
      expect(seconds > 0.2 && seconds <= PHYSICS.longest).toBe(true);
      expect(value === null).toBe(why !== "flat");
      if (value === null) continue;
      const [w, x, y, z] = poses.slice(-4);
      const seen = faceUp({ w, x, y, z });
      expect(seen.value).toBe(value);
      expect(seen.flat >= 0.99).toBe(true);
      faces[value - 1] += 1;
    }
    const mean = faces.reduce((a, b) => a + b) / 6;
    const chi2 = faces.reduce((sum, count) => sum + (count - mean) ** 2 / mean, 0);
    // A fair die goes over this once in a thousand times.
    expect(chi2).toBeLessThan(20.5);
  });

  it("a strength from outside 0 to 1 is brought back to it", () => {
    const thrown = (power: number) => packThrow(toss(power, 4, seeded(3)));
    expect(thrown(50)).toEqual(thrown(1));
    expect(thrown(-3)).toEqual(thrown(0));
  });

  it("a die that stays leaning has no number", () => {
    // No face is ever flat enough for these rules.
    const rules = { ...PHYSICS, flat: 1.1 } as unknown as typeof PHYSICS;
    const { value, why } = throwDice(RAPIER, { power: 0.5, corner: { x: 0.6, z: 0.8 }, random: seeded(5), rules });
    expect([value, why]).toEqual([null, "leaning"]);
  });

  it("knocks against the pawns, as here as in the other repository", () => {
    const hash = createHash("sha256");
    const random = seeded(77);
    let moved = 0;
    for (let i = 0; i < 60; i += 1) {
      const thrown = among(random);
      hash.update(JSON.stringify(packThrow(thrown)));
      // Lying on the board, never on a pawn.
      if (thrown.value !== null) expect(thrown.poses.at(-6)! < PHYSICS.lies).toBe(true);
      const end = (pawns?: typeof PAWNS) => among(seeded(i + 1), pawns).poses.slice(-7).join();
      if (end() !== end([])) moved += 1;
    }
    expect(moved).toBeGreaterThan(20);
    expect(hash.digest("hex").slice(0, 24)).toBe("9d5e56ee46cd0243c6c40d84");
  });

  it("finds the pawns where they are drawn", () => {
    for (const [players, seat, position, pawn, x, z] of DRAWN) {
      const spot = spotOf(position, getTrack(players).colors[seat], pawn, players);
      expect(Math.hypot(spot.x - x, spot.z - z) < 0.01).toBe(true);
    }
  });

  it("a throw comes out of its message as it went in", () => {
    const thrown = toss(1, 6, seeded(9));
    const packed = packThrow(thrown);
    expect(JSON.stringify(packed).length < 4_000).toBe(true);
    const back = unpackThrow(packed);
    expect(back.value).toBe(thrown.value);
    expect(back.poses.length).toBe(thrown.poses.length);
    expect(thrown.poses.every((number, index) => Math.abs(number - back.poses[index]) < 0.002)).toBe(true);
  });
});

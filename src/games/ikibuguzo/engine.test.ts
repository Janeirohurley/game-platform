import { expect, test } from "bun:test";

import { chooseMove } from "./computer";
import {
  isPrep,
  landing,
  matchEnd,
  movesOf,
  newRound,
  play,
  playTurn,
  randomPrep,
  readRules,
  rhythmOf,
  roundEnd,
  startPits,
  total,
  USUAL_RULES,
  type Pits,
  type RoundEnd,
  type Side,
} from "./engine";

const rules = USUAL_RULES;
/** `pits({ 3: 2 })`: two pebbles in pit 3. */
const pits = (filled: Record<number, number>): Pits =>
  Array.from({ length: 16 }, (_, pit) => filled[pit] ?? 0);
/** The same chance at each run. */
const dice = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

test("64 pebbles at every moment, and every round ends", () => {
  const random = dice(42);
  for (let game = 0; game < 60; game += 1) {
    let round = newRound(randomPrep(random), randomPrep(random), (game % 2) as Side);
    while (!roundEnd(round, rules)) {
      const [mine, other] = [round.board[round.side], round.board[round.side === 0 ? 1 : 0]];
      const move = chooseMove(mine, other, rules, "tranquille", random)!;
      ({ round } = play(round, move, rules));
      expect(total(round.board[0]) + total(round.board[1])).toBe(64);
    }
  }
});

test("a lone pebble goes to the next pit", () => {
  const { mine, steps } = playTurn(pits({ 3: 1 }), pits({ 0: 1 }), { pit: 3 }, rules);
  expect(mine).toEqual(pits({ 4: 1 }));
  expect(steps.at(-1)).toEqual({ type: "stop", pit: 4, reason: "empty" });
  expect(movesOf(pits({ 3: 1 }), { ...rules, seul: "non" })).toEqual([]);
});

test("a relay takes the whole pit and goes on", () => {
  const { mine, steps } = playTurn(pits({ 0: 1, 1: 2 }), pits({}), { pit: 0 }, rules);
  expect(steps.map(({ type }) => type)).toEqual(["sow", "relay", "sow", "stop"]);
  expect(mine).toEqual(pits({ 2: 1, 3: 1, 4: 1 }));
});

test("one full pit in front is enough to capture, front or back", () => {
  // Facing pit 10: 13 in front, 2 behind.
  for (const pit of [13, 2]) {
    const mine = pits({ 9: 1, 10: 1 });
    const { captured, other, steps } = playTurn(mine, pits({ [pit]: 5, 0: 1 }), { pit: 9 }, rules);
    expect(captured).toBe(5);
    expect(other).toEqual(pits({ 0: 1 }));
    // Sown again from the pit of the start.
    expect(steps[2]).toEqual({ type: "sow", from: 9, hand: 5, to: [10, 11, 12, 13, 14] });
    expect(
      playTurn(mine, pits({ [pit]: 5 }), { pit: 9 }, { ...rules, prise: "deux" }).captured,
    ).toBe(0);
  }
});

test("a capture at pit 15 takes pits 8 and 7", () => {
  const turn = playTurn(pits({ 14: 1, 15: 1 }), pits({ 8: 2, 7: 1, 0: 1 }), { pit: 14 }, rules);
  expect(turn.steps[1]).toEqual({ type: "capture", pit: 15, taken: [8, 7], hand: 3 });
  expect(turn.other).toEqual(pits({ 0: 1 }));
});

test("more than 16 pebbles go round, the pit of the start included", () => {
  const { steps } = playTurn(pits({ 0: 18 }), pits({}), { pit: 0 }, rules);
  expect(steps[0]).toMatchObject({ hand: 18 });
  expect(steps[0].type === "sow" && steps[0].to.slice(14)).toEqual([15, 0, 1, 2]);
  expect(landing(pits({ 0: 18 }), 0)).toBe(2);
});

test("a turn that goes round in circles is stopped", () => {
  const random = dice(7);
  let loops = 0;
  // With nothing to capture, some boards never fall in an empty pit.
  for (let k = 0; k < 20_000 && !loops; k += 1) {
    const mine = Array.from({ length: 16 }, () => Math.floor(random() * 5));
    for (const move of movesOf(mine, rules)) {
      const { steps, mine: after } = playTurn(mine, pits({}), move, rules);
      expect(total(after)).toBe(total(mine));
      if (steps.at(-1)?.type === "stop" && (steps.at(-1) as { reason: string }).reason === "loop") loops += 1;
    }
  }
  expect(loops).toBeGreaterThan(0);
});

test("the ends of a round", () => {
  const at = (mine: Pits, other: Pits, withoutCapture = 0) => ({
    board: [mine, other] as [Pits, Pits],
    side: 0 as const,
    turns: 9,
    withoutCapture,
  });
  expect(roundEnd(at(pits({}), pits({ 1: 64 })), rules)).toEqual({ winner: 1, reason: "empty", turns: 9 });
  expect(roundEnd(at(pits({ 1: 1 }), pits({ 1: 63 })), { ...rules, seul: "non" })?.reason).toBe("blocked");
  expect(roundEnd(at(pits({ 1: 40 }), pits({ 1: 24 }), 30), rules)).toMatchObject({ winner: 0, reason: "no-capture" });
  expect(roundEnd(at(pits({ 1: 32 }), pits({ 1: 32 }), 30), rules)?.winner).toBe(-1);
  expect(roundEnd(at(startPits(), startPits()), rules)).toBeNull();
});

test("the four ends of a match", () => {
  const end = (winner: Side | -1, turns = 5): RoundEnd => ({ winner, turns, reason: "empty" });
  expect(matchEnd([end(0)], rules)).toBeNull();
  expect(matchEnd([end(1), end(1)], rules)).toEqual({ winner: 1, reason: "rounds", score: [0, 2] });
  expect(matchEnd([end(0, 7), end(1, 4)], rules)).toMatchObject({ winner: 1, reason: "faster" });
  expect(matchEnd([end(0), end(1)], rules)).toMatchObject({ winner: -1, reason: "even" });
  expect(matchEnd([end(-1), end(1)], rules)).toMatchObject({ winner: 1, reason: "rounds" });
  expect(matchEnd([end(0)], { ...rules, manches: 1 })).toMatchObject({ winner: 0, reason: "rounds" });
});

test("a preparation is 16 pits and 32 pebbles", () => {
  expect(isPrep(startPits())).toBe(true);
  expect(isPrep(randomPrep())).toBe(true);
  for (const bad of [null, "4", pits({ 1: 31 }), [...startPits(), 0], pits({ 1: 33, 2: -1 }), pits({ 1: 31.5, 2: 0.5 })]) {
    expect(isPrep(bad)).toBe(false);
  }
});

test("one speed: 200 ms between two pebbles of any sowing", () => {
  const { steps } = playTurn(pits({ 0: 3, 3: 4 }), pits({}), { pit: 0 }, rules);
  expect(rhythmOf(steps)).toEqual({ times: [300, 900, 1260, 2260], duration: 2610 });
});

test("the rules sent by anyone are read again", () => {
  expect(readRules(null)).toEqual(USUAL_RULES);
  expect(readRules({ temps: 5, manches: 90, prep: {} })).toEqual(USUAL_RULES);
  const changed = readRules({ temps: 30, prise: "deux" });
  expect(changed).toEqual({ ...USUAL_RULES, temps: 30, prise: "deux" });
  expect(readRules({ seul: "non" }, changed)).toEqual({ ...changed, seul: "non" });
  expect(readRules(changed)).toEqual(changed);
});

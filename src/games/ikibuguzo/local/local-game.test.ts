import { expect, test } from "bun:test";

import { movesOf, playTurn, rhythmOf, total, USUAL_RULES } from "../engine";
import type { TableEvent } from "../table";
import { LocalIkibuguzo } from "./local-game";

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
/** Plays until the end of the round, skipping every turn. */
async function playRound(game: LocalIkibuguzo) {
  for (let k = 0; k < 400 && game.view().phase !== "end"; k += 1) {
    const { phase, open, round, showing } = game.view();
    if (showing !== null) game.skip();
    else if (phase === "play" && open && round) {
      const { side, board } = round;
      const [move] = movesOf(board[side], game.view().rules);
      game.touch(side, move.pit);
      game.touch(side, move.pit);
    } else await wait(50);
    expect(game.board().flat().length).toBe(32);
    expect(total(game.board().flat()) + (game.view().hand?.ids.length ?? 0)).toBe(64);
  }
  expect(game.view().phase).toBe("end");
}

test("prepare: take, put one by one, put back, ready", () => {
  const game = new LocalIkibuguzo();
  game.start(USUAL_RULES, "club");
  expect(game.view()).toMatchObject({ phase: "prep", near: 0, seconds: 60 });
  game.touch(1, 8); // The other side does not move.
  expect(game.view().hand).toBeNull();
  game.touch(0, 8);
  expect(game.view().hand?.ids.length).toBe(4);
  game.setOneByOne(true);
  game.touch(0, 0);
  game.touch(0, 0);
  game.touch(0, 1);
  expect(game.board()[0].slice(0, 2)).toEqual([2, 1]);
  expect(game.view().hand?.ids.length).toBe(1);
  game.ready(); // What is left in the hand goes back.
  expect(game.view().phase).toBe("reveal");
  expect(game.board()[0]).toEqual([2, 1, 0, 0, 0, 0, 0, 0, 1, 4, 4, 4, 4, 4, 4, 4]);
  game.stop();
});

test("same screen: the first preparation is gone before the second", () => {
  const game = new LocalIkibuguzo();
  game.start(USUAL_RULES, null);
  game.arrange("everywhere");
  game.ready();
  expect(game.view().phase).toBe("pass");
  expect(game.board()[0]).not.toContain(2);
  game.takeDevice();
  expect(game.view()).toMatchObject({ phase: "prep", near: 1, open: true });
  expect(game.board()[0]).not.toContain(2);
  game.ready();
  expect(game.view()).toMatchObject({ phase: "reveal", near: 0 });
  expect(game.board()[0]).toEqual(Array(16).fill(2));
  game.stop();
});

test("a turn is shown at one speed, and ends as the engine says", async () => {
  const rules = { ...USUAL_RULES, prep: "quatre" as const };
  const game = new LocalIkibuguzo();
  game.start(rules, null);
  await wait(1_400);
  const { round } = game.view();
  expect(game.view().phase).toBe("play");
  const { side, board } = round!;
  const drops: number[] = [];
  game.watch((event: TableEvent) => event.type === "drop" && drops.push(performance.now()));
  game.touch(side, 15);
  expect(game.view().choice).toBe(15);
  const began = performance.now();
  game.sow();
  const turn = playTurn(board[side], board[side === 0 ? 1 : 0], { pit: 15 }, rules);
  const { duration } = rhythmOf(turn.steps);
  while (game.view().showing !== null) await wait(5);
  expect(Math.abs(performance.now() - began - duration)).toBeLessThan(duration * 0.05 + 60);
  expect(game.board()[side]).toEqual(turn.mine);
  const first = drops.slice(1, 4).map((at, k) => at - drops[k]);
  for (const gap of first) expect(Math.abs(gap - 200)).toBeLessThan(40);
  game.stop();
}, 60_000);

test("two rounds, each starts one, then the end of the match", async () => {
  const game = new LocalIkibuguzo();
  game.start({ ...USUAL_RULES, prep: "quatre" }, null);
  const first = game.view().round!.side;
  await playRound(game);
  expect(game.view().match).toBeNull();
  game.nextRound();
  expect(game.view().round!.side).not.toBe(first);
  await playRound(game);
  expect(game.view().ends.length).toBe(2);
  expect(game.view().match).not.toBeNull();
}, 60_000);

test("the pause holds the clock and the computer", async () => {
  const game = new LocalIkibuguzo();
  game.start(USUAL_RULES, "club");
  game.setPaused(true);
  await wait(2_100);
  expect(game.view().seconds).toBe(60);
  game.setPaused(false);
  expect(game.view().seconds).toBe(59);
  game.stop();
});

import { expect, test } from "bun:test";

import { findClearedLines } from "./cleared-lines";
import { cellSize, consoleScale } from "./components/console/console-size";
import { applyInput, createGame, type TetrisInput, type TetrisState } from "./engine";

/** Une partie jouée au hasard, avec des lignes presque pleines en bas. */
function play(seed: number, onStep: (before: TetrisState, after: TetrisState, seen: TetrisState) => void) {
  let random = seed;
  const next = () => (random = (random * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;
  let game = createGame(seed, 1, 0);
  // Dix colonnes sauf deux : une pièce posée au bon endroit remplit des lignes.
  game = {
    ...game,
    board: game.board.map((row, y) => row.map((_, x) => (y >= 8 && x !== 4 && x !== 5 ? 1 : 0))),
  };
  let seen = game;
  const inputs: TetrisInput[] = ["left", "right", "rotate", "softDrop", "hardDrop", "tick"];
  for (let i = 0; i < 400 && game.status === "playing"; i++) {
    const after = applyInput(game, inputs[Math.floor(next() * inputs.length)]);
    onStep(game, after, seen);
    if (after.board !== game.board || next() < 0.4) seen = after;
    game = after;
  }
}

test("retrouve toujours les lignes tombées, une par une", () => {
  let cleared = 0;
  for (let seed = 1; seed <= 300; seed++) {
    play(seed, (before, after) => {
      const found = findClearedLines(before, after);
      if (after.lines === before.lines) return expect(found).toBeNull();
      cleared++;
      expect(found?.rows).toHaveLength(after.lines - before.lines);
      expect(found?.rows.every((y) => found.board[y].every((cell) => cell !== 0))).toBe(true);
    });
  }
  expect(cleared).toBeGreaterThan(50);
});

test("avec des envois manqués : les bonnes lignes, ou rien", () => {
  let found = 0;
  let missed = 0;
  for (let seed = 1; seed <= 300; seed++) {
    play(seed, (before, after, seen) => {
      if (after.lines === before.lines) return;
      const lines = findClearedLines(seen, after);
      if (!lines) return void missed++;
      found++;
      expect(lines.rows).toHaveLength(after.lines - seen.lines);
    });
  }
  expect(found).toBeGreaterThan(missed * 5);
});

test("la plus grande case entière qui tient", () => {
  expect(cellSize(390, 575).cell).toBe(26);
  expect(cellSize(360, 520).cell).toBe(23);
  expect(cellSize(100, 100).cell).toBe(8);
  expect(consoleScale(970, 872)).toBeCloseTo(0.908, 3);
  expect(consoleScale(5000, 5000)).toBe(1.15);
});

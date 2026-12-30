import { describe, expect, test } from "bun:test";

import { chooseMove } from "../bot/bot";
import { withMove, withRoll } from "../engine/turns";
import { choicesOf } from "../moves";
import { spotOf } from "../pieces";
import { progressForPieces } from "../utils/progress";
import { legalMoves } from "../utils/rules";
import type { GameState } from "../types/game";
import { finishedPositionFor, homeColumnStartFor } from "./boardPositions";
import { createTrack, LUDO_PALETTE, PIECES_PER_PLAYER, type BoardPoint } from "./track";

/*
 * The eight-armed board, for seven and eight players. The same numbers are in
 * `server-games/test/ludo-octo-board.test.ts`.
 */
const CELL = 0.84;
const cells = (a: BoardPoint, b: BoardPoint) => Math.hypot(a.x - b.x, a.z - b.z) / CELL;

/** A game in progress, all computers, every pawn at `positions`. */
const game = (positions: number[][]): GameState => ({
  players: positions.map((list, seat) => ({
    id: `p${seat}`,
    name: `p${seat}`,
    color: LUDO_PALETTE[seat],
    isActive: false,
    pieces: list.map((position, index) => ({
      id: `p${seat}:${index}`, playerId: `p${seat}`, position, isSelected: false, canMove: false,
    })),
  })),
  currentPlayerIndex: 0,
  diceValue: null,
  gamePhase: "playing",
  winner: null,
  lastRoll: null,
  canRollAgain: false,
  turnStartTime: null,
  autoPlayEnabled: false,
  playerCount: positions.length,
});

for (const size of [7, 8]) {
  describe(`${size} players`, () => {
    const track = createTrack(size);

    test("same numbers as the game server", () => {
      expect(track.ringLength).toBe(104);
      expect(track.homeColumnStart).toBe(103);
      expect(track.finishedPosition).toBe(109);
      expect(homeColumnStartFor(size)).toBe(103);
      expect(finishedPositionFor(size)).toBe(109);
      expect(track.seats.map(({ offset }) => offset)).toEqual(
        [0, 13, 26, 39, 52, 65, 78, 91].slice(0, size),
      );
      expect([...track.safeCells].sort((a, b) => a - b)).toEqual(
        [0, 8, 13, 21, 26, 34, 39, 47, 52, 60, 65, 73, 78, 86, 91, 99],
      );
      expect(track.colors).toEqual(LUDO_PALETTE.slice(0, size));
      expect(track.arms.filter(({ seat }) => !seat)).toHaveLength(8 - size);
    });

    test("a pawn always steps on a cell next to its own, and no two cells overlap", () => {
      for (const color of track.colors) {
        const path = track.pathOf(color);
        expect(path).toHaveLength(109);
        // One cell at a time, but for the eight longer steps between two arms.
        const steps = path.slice(1).map((cell, i) => cells(path[i], cell));
        const long = steps.filter((step) => step > 1.01);
        expect(long).toHaveLength(8);
        for (const step of long) expect(step).toBeLessThan(2.2);
      }
      const all = [...track.ring, ...track.arms.flatMap(({ homeColumn }) => homeColumn)];
      all.forEach((a, i) => all.slice(i + 1).forEach((b) => expect(cells(a, b)).toBeGreaterThan(0.95)));
      for (const { base } of track.arms) {
        for (const place of base) for (const cell of all) expect(cells(place, cell)).toBeGreaterThan(0.9);
      }
    });

    test("the pawns of a base stand on the circles of the picture", () => {
      const first = spotOf(-1, "yellow", 0, size);
      const angle = (-67.5 * Math.PI) / 180;
      const centre = { x: 0.87 * 10.7 * Math.cos(angle), z: 0.87 * 10.7 * Math.sin(angle) };
      expect(Math.hypot(first.x - centre.x, first.z - centre.z)).toBeCloseTo(1.26 * 0.86, 6);
    });

    test("computers play a whole game, four pawns home", () => {
      let seed = size;
      const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      let state = game(Array.from({ length: size }, () => [-1, -1, -1, -1]));
      let rolls = 0;
      while (state.gamePhase === "playing" && rolls < 60_000) {
        rolls++;
        const turn = state.currentPlayerIndex;
        state = withRoll(state, 1 + Math.floor(random() * 6), 0);
        if (state.diceValue === null) continue;
        const { color, pieces } = state.players[turn];
        const seated = pieces.map(({ position }, index) => ({ index, position }));
        const move = chooseMove(
          "hard",
          legalMoves(size, color, seated, state.diceValue),
          {
            playerCount: size, color, dice: state.diceValue, pieces: seated,
            opponents: state.players.filter((_, seat) => seat !== turn).map((player) => ({
              color: player.color,
              pieces: player.pieces.map(({ position }, index) => ({ index, position })),
            })),
          },
          random,
        );
        state = withMove(state, turn, move!.move.pieceIndex, 0);
      }
      expect(state.gamePhase).toBe("finished");
      expect(state.winner!.pieces.map(({ position }) => position)).toEqual(Array(PIECES_PER_PLAYER).fill(109));
      expect(progressForPieces(state.winner!.pieces, size)).toBe(100);
    });
  });
}

test("the last colours take and are taken; the lane is private", () => {
  // Turquoise starts at 91: cell 14 of its way is cell 1 of the ring, where yellow stands.
  const seats = Array.from({ length: 8 }, () => [-1, -1, -1, -1]);
  seats[0] = [1, 103, -1, -1];
  seats[7] = [10, -1, -1, -1];
  const state = { ...game(seats), currentPlayerIndex: 7 };
  const after = withMove(withRoll(state, 4, 0), 7, 0, 0);
  expect(after.players[7].pieces[0].position).toBe(14);
  expect(after.players[0].pieces.map(({ position }) => position)).toEqual([-1, 103, -1, -1]);
  expect(after.currentPlayerIndex).toBe(7); // taking gives another turn

  const past = withRoll({ ...game(seats), currentPlayerIndex: 7 }, 3, 0);
  expect(withMove(past, 7, 0, 0).currentPlayerIndex).toBe(0); // the eighth, then the first
});

test("two captures of the drawing (screen 16)", () => {
  const { players } = game([
    [96, 20, -1, 46], [33, -1, -1, 71], [12, 106, -1, 102], [5, -1, 11, -1],
    [50, 84, -1, -1], [-1, 27, 109, -1], [64, -1, 38, -1], [19, -1, -1, 90],
  ]);
  expect(choicesOf(players, players[0], 4, 8).map(({ number, label, victims }) =>
    [number, label, ...victims.map(({ name }) => name)].join(" "),
  )).toEqual(["1 Avancer", "2 Prendre p2", "4 Prendre p3"]);
});

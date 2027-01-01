// Le Ludo de Kinyinya : pas d'abri, entrée qui prend tout, route fermée, cachot.
// Les mêmes cas que `test/ludo-local.test.ts` du serveur de jeu.

import { describe, expect, test } from "bun:test";

import { movesOf, withMove, withRoll } from "./engine/turns";
import { turnMessage } from "./labels";
import { choicesOf, describe as described } from "./moves";
import { JAILED, positionsOf, walkBetween } from "./pieces";
import { LUDO_PALETTE, type LudoColor, type LudoVariant } from "./data/track";
import type { GameState } from "./types/game";
import { getTrack } from "./utils/positionUtils";

function game(positions: number[][], variant: LudoVariant = "kinyinya"): GameState {
  return {
    players: positions.map((list, seat) => ({
      id: `p${seat}`,
      name: LUDO_PALETTE[seat],
      color: LUDO_PALETTE[seat],
      isActive: false,
      pieces: list.map((position, index) => ({
        id: `p${seat}:${index}`,
        playerId: `p${seat}`,
        position,
        isSelected: false,
        canMove: false,
      })),
    })),
    currentPlayerIndex: 0,
    diceValue: null,
    gamePhase: "playing",
    winner: null,
    lastRoll: null,
    canRollAgain: false,
    turnStartTime: 0,
    autoPlayEnabled: false,
    playerCount: positions.length,
    variant,
  };
}
const jail = (state: GameState, seat: number, index: number, jailedBy: LudoColor) => {
  Object.assign(state.players[seat].pieces[index], { position: -1, jailedBy });
  return state;
};
const pieces = (state: GameState, seat: number) =>
  state.players[seat].pieces.map(({ position, jailedBy }) => jailedBy ?? position);
const playable = (state: GameState, dice: number) =>
  movesOf(state, dice).map(({ pieceIndex }) => pieceIndex);
const play = (state: GameState, dice: number, piece: number) =>
  withMove(withRoll(state, dice, 1), state.currentPlayerIndex, piece, 2);

// Four players: red enters on cell 13 of the ring, the 13th of yellow.
describe("Kinyinya", () => {
  test("no shelter: taken on a star, kept in jail; the classic game still protects", () => {
    // Yellow goes to its 8, the star; red is there on its own 47.
    const at = [[5, -1, -1, -1], [47, 10, -1, -1], [-1, -1, -1, -1], [-1, -1, -1, -1]];
    const after = play(game(at), 3, 0);
    expect(pieces(after, 1)).toEqual(["yellow", 10, -1, -1]);
    expect(after.currentPlayerIndex).toBe(0);
    expect(pieces(play(game(at, "classic"), 3, 0), 1)).toEqual([47, 10, -1, -1]);
  });

  test("coming out takes everyone on the entry", () => {
    // The entry of yellow is the 39th of red and the 26th of blue.
    const at = [[-1, -1, -1, -1], [39, 39, 39, 2], [26, -1, -1, -1], [-1, -1, -1, -1]];
    const after = play(game(at), 6, 0);
    expect(pieces(after, 1)).toEqual(["yellow", "yellow", "yellow", 2]);
    expect(pieces(after, 2)[0]).toBe("yellow");
    expect(pieces(after, 0)[0]).toBe(0);
  });

  test("two pawns together close the road, one alone does not", () => {
    const closed = game([[10, -1, -1, -1], [0, 0, -1, -1], [-1, -1, -1, -1], [-1, -1, -1, -1]]);
    expect([1, 2, 3, 4, 5, 6].map((dice) => playable(closed, dice).includes(0))).toEqual([
      true, true, false, false, false, false,
    ]);
    const alone = game([[10, -1, -1, -1], [0, 1, -1, -1], [-1, -1, -1, -1], [-1, -1, -1, -1]]);
    expect(playable(alone, 5)).toEqual([0]);
    // Its owner passes, and the classic game has no such thing.
    const own = game([[10, 13, 13, -1], [-1, -1, -1, -1], [-1, -1, -1, -1], [-1, -1, -1, -1]]);
    expect(playable(own, 5)).toEqual([0, 1, 2]);
    expect(playable({ ...closed, variant: "classic" }, 5)).toEqual([0]);
  });

  test("a 6 takes one pawn out of a jail, to the base; another 6 brings it out", () => {
    const at = [[20, -1, -1, -1], [30, -1, -1, -1], [-1, -1, -1, -1], [-1, -1, -1, -1]];
    let state = game(at);
    for (const [index, color] of [[1, "red"], [2, "red"], [3, "blue"]] as const) jail(state, 0, index, color);
    expect(playable(state, 5)).toEqual([0]);
    // One choice per jail.
    expect(
      choicesOf(state.players, state.players[0], 6, 4, "kinyinya").map(
        ({ label, jailer }) => `${label} ${jailer?.name ?? ""}`.trim(),
      ),
    ).toEqual(["Avancer", "Récupérer red", "Récupérer blue"]);

    const before = positionsOf(state.players);
    state = play(state, 6, 1);
    expect(pieces(state, 0)).toEqual([20, -1, "red", "blue"]);
    expect(state.currentPlayerIndex).toBe(0);
    expect(walkBetween(before, state.players)).toEqual({
      player: "p0", piece: "p0:1", from: JAILED, path: [-1], taken: [], six: true,
    });
    expect(pieces(play(state, 6, 1), 0)).toEqual([20, 0, "red", "blue"]);
  });

  test("what is written says where the pawn goes", () => {
    const say = (who: "mine" | "theirs") =>
      turnMessage({
        who, name: "Kevin", color: "yellow", watching: false, rolling: false, dice: null,
        choices: 0, nothing: false, forced: false, moving: false, leaving: false,
        news: { victims: [{ mine: who === "theirs", name: "Aline", color: "red" }], finished: false, six: false, jail: true },
      }).text;
    expect(say("mine")).toBe("Le pion d’Aline est dans ton cachot");
    expect(say("theirs")).toBe("Il est dans son cachot");
  });

  test.each([2, 4, 6, 8])("whole games with %p players always end, one colour per cell", (count) => {
    let seed = count;
    const random = (max: number) => {
      seed = (seed * 48271) % 2147483647;
      return seed % max;
    };
    const track = getTrack(count, "kinyinya");
    for (let round = 0; round < 15; round += 1) {
      let state = game(Array.from({ length: count }, () => [-1, -1, -1, -1]));
      let turns = 0;
      while (state.gamePhase === "playing") {
        if (++turns > 60_000) throw new Error("never ends");
        state = withRoll(state, 1 + random(6), turns);
        if (state.diceValue === null) continue;
        const moves = movesOf(state, state.diceValue);
        state = withMove(state, state.currentPlayerIndex, moves[random(moves.length)].pieceIndex, turns);
        const cells = new Map<number, string>();
        for (const { color, pieces: pawns } of state.players) {
          for (const { position } of pawns) {
            if (position < 0 || position >= track.homeColumnStart) continue;
            const cell = track.ringIndexOf(color, position);
            expect(cells.get(cell) ?? color).toBe(color);
            cells.set(cell, color);
          }
        }
      }
    }
  });
});

test("pour des points, l'écran ne dit ni où un pion arrive ni qui il prend", () => {
  // The yellow pawn lands two cells further, where a red one stands.
  const { ringIndexOf } = getTrack(2, "classic");
  const there = Array.from({ length: 50 }, (_, at) => at).find((at) => ringIndexOf("red", at) === ringIndexOf("yellow", 12))!;
  const { players } = game([[10, -1, -1, -1], [there, -1, -1, -1]], "classic");
  const [shown] = choicesOf(players, players[0], 2, 2, "classic");
  const [hidden] = choicesOf(players, players[0], 2, 2, "classic", false);
  expect([shown.label, shown.victims.length]).toEqual(["Prendre", 1]);
  expect([hidden.label, hidden.victims.length, described(hidden, 2)]).toEqual(["Avancer", 0, "Avancer"]);
  expect(hidden.move).toEqual(shown.move);
});

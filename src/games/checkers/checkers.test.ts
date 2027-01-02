import { expect, test } from "bun:test";

import { chooseMove } from "./engine/brain";
import { decodeBoard, encodeBoard } from "./engine/board";
import { applyMove, createInitialState, legalMoves } from "./engine/rules";
import type { GameState } from "./engine/types";
import { endText, turnMessage, type TurnFacts } from "./labels";
import { follow, track } from "./pieces";

const at = (rows: string, turn: "white" | "black" = "white"): GameState => ({
  board: decodeBoard(rows.replace(/\s/g, "")),
  turn,
  idlePlies: 0,
  outcome: { kind: "playing" },
});
const NAMES = { white: "Kevin", black: "Aline" };

test("the pieces follow every move of whole games, and keep their id", () => {
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let game = 0; game < 60; game++) {
    let state = createInitialState();
    let pieces = track(state.board);
    while (state.outcome.kind === "playing") {
      const moves = legalMoves(state);
      const move = moves[Math.floor(random() * moves.length)];
      const before = new Map(pieces.map(({ id, square }) => [square, id]));
      state = applyMove(state, move);
      const next = follow(pieces, state.board, [move.from, ...move.path]);
      pieces = next.pieces;
      const board = Array(64).fill(null);
      for (const { square, color, kind } of pieces) board[square] = { color, kind };
      expect(encodeBoard(board)).toBe(encodeBoard(state.board));
      expect(next.walk?.id).toBe(before.get(move.from)!);
      expect(next.walk?.taken.map(({ square }) => square).sort()).toEqual([...move.captures].sort());
      expect(next.walk?.promoted).toBe(move.promotes);
      expect(pieces.find(({ id }) => id === next.walk?.id)?.square).toBe(move.to);
    }
  }
});

test("a chain that ends where it started, and a board seen after a cut", () => {
  const state = at("........ ........ .b.b.... ........ .b.b.... ..W..... ........ ........");
  const move = legalMoves(state).find(({ from, to }) => from === to)!;
  expect(move.captures).toHaveLength(4);
  const after = applyMove(state, move);
  const { walk } = follow(track(state.board), after.board, [move.from, ...move.path]);
  expect([walk?.path.length, walk?.taken.length]).toEqual([5, 4]);
  expect(follow(track(createInitialState().board), state.board, []).walk).toBeNull();
});

test("the message of the turn", () => {
  const facts: TurnFacts = { side: "white", who: "mine", name: "Kevin", mustTake: 0, origins: 4, chosen: false, jumps: 0, choices: 0, refused: false, pliesLeft: 50 };
  const say = (more: Partial<TurnFacts>) => {
    const { name, title, text } = turnMessage({ ...facts, ...more });
    return [name, title, text].filter(Boolean).join(" ");
  };
  expect(say({})).toBe("À toi de jouer Choisis un pion");
  expect(say({ who: "shared", side: "black", mustTake: 1 })).toBe("Aux rouges de jouer Tu dois prendre");
  expect(say({ chosen: true })).toBe("Où va ton pion ? Touche un point jaune");
  expect(say({ chosen: true, mustTake: 2, choices: 1 })).toBe("Prends 2 pions Suis les numéros");
  expect(say({ chosen: true, mustTake: 2, choices: 2 })).toBe("Prends 2 pions Touche un rond jaune");
  expect(say({ chosen: true, mustTake: 3, jumps: 1, choices: 1 })).toBe("Continue ! Encore 2 pions à prendre");
  expect(say({ refused: true, mustTake: 1, origins: 1 })).toBe("Coup impossible Le pion entouré doit prendre");
  expect(say({ refused: true })).toBe("Coup impossible Choisis un pion entouré");
  expect(say({ pliesLeft: 11 })).toBe("À toi de jouer Choisis un pion");
  expect(say({ pliesLeft: 10 })).toBe("À toi de jouer Partie nulle dans 10 coups");
  expect(say({ pliesLeft: 1 })).toBe("À toi de jouer Partie nulle dans 1 coup");
  expect(say({ who: "theirs", name: "Aline", crowned: true })).toBe("Aline a une dame Elle avance et recule d’une case");
});

test("the five ends say their real reason", () => {
  const say = (reason: Parameters<typeof endText>[0]["reason"], viewer: "white" | "black") =>
    Object.values(endText({ winner: "white", reason }, NAMES, viewer)).join(" ");
  expect(say("captured-all", "white")).toBe("Bien joué ! Aline n’a plus de pion.");
  expect(say("no-moves", "black")).toBe("Kevin gagne Tu n’as plus de coup possible.");
  expect(say("timeout", "white")).toBe("Bien joué ! Le temps d’Aline est fini.");
  expect(say("timeout", "black")).toBe("Kevin gagne Ton temps est fini.");
  expect(say("forfeit", "white")).toBe("Bien joué ! Aline a quitté la partie.");
  expect(endText({ winner: null, reason: "idle-plies" }, NAMES, "white").title).toBe("Partie nulle");
  expect(endText({ winner: "black", reason: "captured-all" })).toEqual({ title: "Les rouges gagnent !", text: "Les blancs n’ont plus de pion." });
});

test("the computer sees further at each level, and always plays a legal move", () => {
  // Kept the same from one run to the next.
  let seed = 11;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  // Whole games: the better level never loses.
  for (const [strong, weak] of [["normal", "easy"], ["hard", "normal"]] as const) {
    for (const side of ["white", "black"] as const) {
      let state = createInitialState();
      while (state.outcome.kind === "playing") {
        const move = chooseMove(state, state.turn === side ? strong : weak, random)!;
        expect(legalMoves(state)).toContainEqual(move);
        state = applyMove(state, move);
      }
      expect(state.outcome.kind === "win" ? state.outcome.winner : side).toBe(side);
      expect(chooseMove(state, strong)).toBeNull();
    }
  }
});

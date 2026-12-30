import { expect, test } from "bun:test";

import { ChessMatch } from "./chess-match";
import { ChessGame } from "./engine/chess-game";
import { tellMove } from "./labels";
import { movePieces, type ChessPiece } from "./pieces";

globalThis.window ??= globalThis as never;

const START = new ChessGame().fen();
const place = (pieces: readonly { square: string; color: string; type: string }[]) =>
  pieces.map(({ square, color, type }) => square + color + type).sort();

/** A room table whose moves come back as they were sent. */
function online(fen = START, history: string[] = []) {
  const match = new ChessMatch();
  const sent: unknown[] = [];
  match.setSender((move) => sent.push(move));
  match.startOnline("w", fen, history);
  return { match, sent };
}

test("the moved pieces are those of the rules", () => {
  const seen = new Set<string>();
  const starts = [
    START,
    "r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1",
    "7k/PPPP4/8/8/8/8/4pppp/K7 w - - 0 1",
  ];
  for (let round = 0; round < 24; round += 1) {
    const game = new ChessGame();
    game.load(starts[round % 3]);
    let pieces: ChessPiece[] = game.boardPieces().map((piece) => ({ ...piece, id: piece.square }));
    for (let ply = 0; ply < 14 && !game.isGameOver(); ply += 1) {
      // The rare moves first, so that each of them is met.
      const moves = game.allLegalMoves();
      const rare = moves.filter(({ san }) => /O-O|=/.test(san));
      const from = rare.length ? rare : moves;
      const chosen = from[Math.floor(Math.random() * from.length)];
      const target = game.pieceAt(chosen.to);
      game.move(chosen as never);
      const move = game.lastMove()!;
      pieces = movePieces(pieces, move);
      expect(place(pieces)).toEqual(place(game.boardPieces()));
      if (move.san.startsWith("O-O-O")) seen.add("long");
      else if (move.san.startsWith("O-O")) seen.add("short");
      if (move.captured && !target) seen.add("en passant");
      if (move.promotion) seen.add(move.promotion);
      expect(tellMove(move)).not.toContain("undefined");
    }
  }
  for (const kind of ["long", "short", "q", "r", "b", "n"]) expect(seen).toContain(kind);
});

test("en passant takes the pawn beside", () => {
  const game = new ChessGame();
  for (const [from, to] of [["e2", "e4"], ["a7", "a6"], ["e4", "e5"], ["d7", "d5"]]) {
    game.move({ from, to } as never);
  }
  const before = game.boardPieces().map((piece) => ({ ...piece, id: piece.square }));
  game.move({ from: "e5", to: "d6" } as never);
  const after = movePieces(before, game.lastMove()!);
  expect(after).toHaveLength(31);
  expect(place(after)).toEqual(place(game.boardPieces()));
});

test("online, a move is only sent, and the board waits for the room", () => {
  const { match, sent } = online();
  match.touch("a1");
  expect(match.view().refused).toBe("a1");
  match.touch("e2");
  expect(match.view().targets.map(({ square }) => square).sort()).toEqual(["e3", "e4"]);
  match.touch("e4");
  expect(sent).toEqual([{ from: "e2", to: "e4" }]);
  expect(match.getFen()).toBe(START);
  expect(match.view().canTouch).toBe(false);
  match.clearPendingIntent();
  expect(match.view().canTouch).toBe(true);
  match.stop();
});

test("a promotion asks first, and may be given up", () => {
  const { match, sent } = online("7k/P7/8/8/8/8/8/K7 w - - 0 1");
  match.touch("a7");
  expect(match.view().targets).toHaveLength(1);
  match.touch("a8");
  expect(match.view().promoting).toBe(true);
  match.cancelPromotion();
  expect(sent).toEqual([]);
  match.touch("a7");
  match.touch("a8");
  match.resolvePromotion("n");
  expect(sent).toEqual([{ from: "a7", to: "a8", promotion: "n" }]);
  match.stop();
});

test("a reconnection finds the captures, the last move and the repetitions again", () => {
  const history = ["e4", "d5", "exd5", "Nf6", "Nf3", "Ng8", "Ng1", "Nf6", "Nf3", "Ng8", "Ng1"];
  const game = new ChessGame();
  for (const san of history) {
    game.move(game.allLegalMoves().find((move) => move.san === san) as never);
  }
  const { match } = online(game.fen(), history);
  const { snapshot } = match.view();
  expect(snapshot.capturedBy.w).toEqual(["p"]);
  expect(snapshot.lastMove?.san).toBe("Ng1");
  match.applyPosition(game.fen(), ["e4"]);
  expect(match.getFen()).toBe(game.fen());
  match.stop();

  const again = [...history, "Nf6"];
  game.move({ from: "g8", to: "f6" } as never);
  expect(online(game.fen(), again).match.view().ended).toBe(game.isGameOver());
  expect(game.isGameOver()).toBe(true);
});

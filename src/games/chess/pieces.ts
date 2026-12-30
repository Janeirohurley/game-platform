import type { ChessColor, ChessMoveRecord } from "./types";

/** A piece keeps its id while it moves: the views make it slide. */
export interface ChessPiece {
  id: string;
  square: string;
  color: ChessColor;
  /** p, n, b, r, q or k. */
  type: string;
}

/** The pieces after a move the rules accepted. */
export function movePieces(
  pieces: readonly ChessPiece[],
  move: ChessMoveRecord,
): ChessPiece[] {
  const { from, to, color, san, captured, promotion } = move;
  const rank = from[1];
  const enPassant =
    captured !== undefined && !pieces.some(({ square }) => square === to);
  const taken = captured === undefined ? null : enPassant ? to[0] + rank : to;
  const [rookFrom, rookTo] = san.startsWith("O-O-O")
    ? [`a${rank}`, `d${rank}`]
    : san.startsWith("O-O")
      ? [`h${rank}`, `f${rank}`]
      : [];

  return pieces
    .filter((piece) => piece.square !== taken)
    .map((piece) => {
      if (piece.color !== color) return piece;
      if (piece.square === from) {
        return { ...piece, square: to, type: promotion ?? piece.type };
      }
      return piece.square === rookFrom && rookTo
        ? { ...piece, square: rookTo }
        : piece;
    });
}

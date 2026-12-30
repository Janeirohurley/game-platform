import {
  BOARD_HEIGHT,
  BOARD_WIDTH,
  clearFullLines,
  collides,
  dropDistance,
  lockPiece,
  type ActivePiece,
  type Board,
  type TetrisState,
} from "./engine";

/** Trois éclats de 90 ms. */
export const FLASH_MS = 270;

type Seen = Pick<TetrisState, "board" | "current" | "lines">;

export interface ClearedLines {
  /** Le plateau juste avant le retrait. */
  board: Board;
  /** Les lignes pleines, de haut en bas. */
  rows: number[];
}

export const sameBoard = (a: Board, b: Board) =>
  a === b || a.every((row, y) => row.every((cell, x) => cell === b[y][x]));

/** Pose la pièce, et vérifie qu'on obtient bien le plateau d'après. */
export function tryPlace(before: Seen, after: Seen, piece: ActivePiece): ClearedLines | null {
  if (collides(before.board, piece)) return null;
  const board = lockPiece(before.board, piece);
  const rows = board.flatMap((row, y) => (row.every((cell) => cell !== 0) ? [y] : []));
  if (rows.length !== after.lines - before.lines) return null;
  return sameBoard(clearFullLines(board).board, after.board) ? { board, rows } : null;
}

/**
 * Retrouve les lignes qui viennent de disparaître, pour les faire clignoter :
 * le moteur les retire dans le même pas que la pose. Seulement du dessin, et
 * ça marche aussi avec ce que le serveur envoie. `null` : rien à montrer.
 */
export function findClearedLines(before: Seen, after: Seen): ClearedLines | null {
  const count = after.lines - before.lines;
  if (count < 1 || count > 4) return null;

  // Le cas ordinaire : la pièce se pose tout droit sous l'endroit où on l'a vue.
  const piece = before.current;
  const straight = tryPlace(before, after, {
    ...piece,
    y: piece.y + dropDistance(before.board, piece),
  });
  if (straight) return straight;

  // En ligne, elle a pu bouger ou tourner entre deux envois du serveur.
  for (let rotation = 0; rotation < 4; rotation++) {
    for (let y = BOARD_HEIGHT - 1; y >= -1; y--) {
      for (let x = 0; x < BOARD_WIDTH; x++) {
        const found = tryPlace(before, after, { type: piece.type, rotation, x, y });
        if (found) return found;
      }
    }
  }
  // Plusieurs pièces posées entre deux envois : on ne montre rien de faux.
  return null;
}

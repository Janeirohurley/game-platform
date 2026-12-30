import type { Board, Color, PieceKind } from "./engine/types";

/** A piece keeps its `id` from square to square: that is what makes it glide. */
export interface TrackedPiece {
  id: number;
  square: number;
  color: Color;
  kind: PieceKind;
}

/** A move being shown, one landing square after the other. */
export interface Walk {
  id: number;
  path: readonly number[];
  /** Where the piece is on `path`. */
  at: number;
  /** Still on the board until the move is over. */
  taken: readonly TrackedPiece[];
  promoted: boolean;
}

let lastId = 0;

export function track(board: Board): TrackedPiece[] {
  return board.flatMap((piece, square) =>
    piece ? [{ id: ++lastId, square, ...piece }] : [],
  );
}

/**
 * The same pieces on the next board, and the move that led there. `lastMove`
 * only gives the squares in between; without it the piece goes straight. A
 * board that is not one move further (a return after a cut) has no walk.
 * `walked` is how many squares of the path the player already showed.
 */
export function follow(
  pieces: readonly TrackedPiece[],
  board: Board,
  lastMove: readonly number[],
  walked = 0,
): { pieces: TrackedPiece[]; walk: Walk | null } {
  const stay = pieces.flatMap((piece) => {
    const now = board[piece.square];
    return now?.color === piece.color ? [{ ...piece, kind: now.kind }] : [];
  });
  const held = new Set(stay.map(({ square }) => square));
  const gone = pieces.filter(({ square }) => !held.has(square));
  const arrived = track(
    board.map((piece, square) => (held.has(square) ? null : piece)),
  );

  const start = lastMove[0];
  const end = lastMove.at(-1);
  const [to] = arrived;
  const mover =
    arrived.length === 0
      ? gone.length > 0 && start === end
        ? pieces.find(({ square }) => square === end && held.has(square))
        : undefined
      : gone.find(({ color }) => color === to.color);
  const taken = gone.filter((piece) => piece !== mover);

  if (
    !mover ||
    arrived.length > 1 ||
    taken.some(({ color }) => color === mover.color)
  ) {
    return { pieces: [...stay, ...arrived], walk: null };
  }

  const square = to?.square ?? mover.square;
  const kind = board[square]!.kind;
  const path =
    start === mover.square && end === square
      ? lastMove
      : [mover.square, square];

  return {
    pieces: [
      ...stay.filter(({ id }) => id !== mover.id),
      { ...mover, square, kind },
    ],
    walk: {
      id: mover.id,
      path,
      at: Math.min(walked + 1, path.length - 1),
      taken,
      promoted: mover.kind !== kind,
    },
  };
}

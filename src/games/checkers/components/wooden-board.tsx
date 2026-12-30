"use client";

import { useRef, type CSSProperties } from "react";

import { cn } from "cn";

import {
  BOARD_SIZE,
  colOf,
  countPieces,
  isPlayable,
  opponentOf,
  rowOf,
} from "../engine/board";
import type { Board, Color, PieceKind } from "../engine/types";
import { SIDES } from "../labels";
import { useCheckersEffects } from "../use-checkers-effects";
import type { CheckersPieces } from "../use-checkers-pieces";
import type { CheckersSelection } from "../use-checkers-selection";
import styles from "./checkers.module.css";

const SQUARES = [...Array(BOARD_SIZE * BOARD_SIZE).keys()].filter((square) =>
  isPlayable(rowOf(square), colOf(square)),
);
const FILES = "abcdefgh";
/** A row is less high than a column is wide: the board leans back a little. */
const ROW_HEIGHT = 0.8988;
const PIECES_PER_SIDE = 12;

const WORDS: Record<Color, Record<PieceKind, string>> = {
  white: { man: "pion blanc", king: "dame blanche" },
  black: { man: "pion rouge", king: "dame rouge" },
};

export function pieceImage(color: Color, kind: PieceKind = "man"): string {
  return `/checkers/${WORDS[color][kind].replace(" ", "-")}.webp`;
}

/** The picture of a piece. Its name is always written next to it. */
export function PieceImage({
  color,
  kind,
  className,
}: {
  color: Color;
  kind?: PieceKind;
  className?: string;
}) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- already at its size
    <img src={pieceImage(color, kind)} alt="" draggable={false} className={className} />
  );
}

/**
 * The wooden board, its pieces and the two trays: pictures and CSS, all
 * measured in `--u`, the width of a square. The squares are the buttons; the
 * pieces only lie on them.
 */
export function WoodenBoard({
  board,
  orientation,
  selection,
  shown,
  lastMove,
  canPlay,
  watching,
}: {
  board: Board;
  /** Whose side is at the bottom. */
  orientation: Color;
  selection: CheckersSelection;
  shown: CheckersPieces;
  lastMove: readonly number[];
  canPlay: boolean;
  /** Nobody here plays: the squares are not buttons to reach. */
  watching?: boolean;
}) {
  const { from, pending, targets, movableFrom, mustTake, rejected } = selection;
  const root = useRef<HTMLDivElement>(null);
  useCheckersEffects(root, shown, selection);
  const flipped = orientation === "black";
  const seen = (square: number) => (flipped ? SQUARE_LAST - square : square);
  const place = (square: number) =>
    ({ "--c": colOf(seen(square)), "--l": rowOf(seen(square)) }) as CSSProperties;

  const [only] = selection.candidates;
  /** The one chain left to play, if there is no choice any more. */
  const chain =
    selection.candidates.length === 1 && only.captures.length > 0 ? only : null;

  const square = (index: number) => {
    const piece = board[index];
    const target = targets.has(index);
    const movable = from === null && movableFrom.has(index);
    return (
      <button
        key={index}
        type="button"
        disabled={watching}
        aria-disabled={!canPlay || undefined}
        aria-pressed={index === from || undefined}
        style={place(index)}
        data-case={index}
        onClick={(event) => {
          // The second press of a double click would put the piece down.
          if (canPlay && event.detail < 2) selection.select(index);
        }}
        aria-label={[
          `${FILES[colOf(index)]}${BOARD_SIZE - rowOf(index)}`,
          piece ? WORDS[piece.color][piece.kind] : "case vide",
          target && "tu peux aller ici",
          movable && (mustTake > 0 ? "doit prendre" : "peut jouer"),
        ]
          .filter(Boolean)
          .join(", ")}
        className={cn(
          styles.case,
          lastMove.includes(index) && styles.dernier,
          index === rejected && styles.refuse,
          target
            ? cn(styles.cible, mustTake > 0 && styles.prise)
            : index === from
              ? styles.choisie
              : movable && (mustTake > 0 ? styles.doit : styles.possible),
        )}
      />
    );
  };

  /** The pieces lost by a side, once they left the board. */
  const tray = (side: Color, className: string) => {
    const lost =
      PIECES_PER_SIDE - shown.pieces.filter(({ color }) => color === side).length;
    return (
      <ul
        data-pris={side}
        className={cn(styles.pris, className)}
        aria-label={`Pions ${SIDES[side].name.toLowerCase()} pris : ${PIECES_PER_SIDE - countPieces(board, side)}`}
      >
        {[...Array(Math.max(0, lost)).keys()].map((n) => (
          <li
            key={n}
            style={
              {
                "--n2": n >> 1,
                "--e2": n % 2,
                "--n3": Math.floor(n / 3),
                "--e3": n % 3,
              } as CSSProperties
            }
          >
            <PieceImage color={side} className={styles.corps} />
          </li>
        ))}
      </ul>
    );
  };

  return (
    <div ref={root} className={styles.plateau}>
      <div aria-hidden className={styles.bois} />
      {tray(orientation, styles.prisHaut)}
      <div
        role="group"
        aria-label="Damier"
        className={styles.cases}
        onKeyDown={(event) => {
          if (event.key === "Escape") selection.reset();
        }}
      >
        {(flipped ? [...SQUARES].reverse() : SQUARES).map(square)}
        {shown.pieces.map(({ id, square: at, color, kind }) => (
          <span
            key={id}
            aria-hidden
            data-pion={id}
            style={place(at)}
            className={cn(
              styles.pion,
              id === shown.lifted && styles.leve,
              chain?.captures.includes(at) && styles.vise,
              id === shown.crowned?.id && styles.couronne,
            )}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- already at its size */}
            <img src="/checkers/ombre.webp" alt="" className={styles.ombre} />
            <PieceImage color={color} kind={kind} className={styles.corps} />
          </span>
        ))}
        {chain && (
          <svg aria-hidden viewBox={`0 0 8 ${8 * ROW_HEIGHT}`} className={styles.trajet}>
            <polyline
              points={[chain.from, ...chain.path]
                .map((at) => `${colOf(seen(at)) + 0.5},${(rowOf(seen(at)) + 0.45) * ROW_HEIGHT}`)
                .join(" ")}
            />
          </svg>
        )}
        {chain &&
          chain.path.length > 1 &&
          chain.path.map(
            (at, jump) =>
              jump >= pending.length && (
                <b key={jump} aria-hidden style={place(at)} className={styles.saut}>
                  {jump + 1}
                </b>
              ),
          )}
      </div>
      {tray(opponentOf(orientation), styles.prisBas)}
    </div>
  );
}

const SQUARE_LAST = BOARD_SIZE * BOARD_SIZE - 1;

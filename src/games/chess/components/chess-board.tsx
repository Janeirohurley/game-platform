"use client";

import { useRef, type CSSProperties } from "react";

import { spotOn } from "@/lib/game-effects";
import { cn } from "cn";

import type { ChessView } from "../chess-match";
import { pieceImage, pieceName } from "../labels";
import { useChessEffects } from "../use-chess-effects";
import styles from "./chess.module.css";

const SQUARES = [..."87654321"].flatMap((rank) =>
  [..."abcdefgh"].map((file) => file + rank),
);

/**
 * The board from above: pictures and CSS, all measured in `--u`, the width of
 * a square. The squares are the buttons; the pieces only lie on them.
 */
export function ChessBoard({
  view,
  watching,
  onTouch,
}: {
  view: ChessView;
  /** Nobody here plays: the squares are not buttons to reach. */
  watching: boolean;
  onTouch: (square: string) => void;
}) {
  const { snapshot, pieces, side, selected, targets, refused, canTouch } = view;
  const { lastMove, inCheck, turn } = snapshot;

  const board = useRef<HTMLDivElement>(null);
  const find = (what: string) => board.current?.querySelector(what) ?? null;
  useChessEffects(view, {
    place: (square) => {
      const at = find(`[data-case="${square}"]`);
      return at && spotOn(at);
    },
    image: (square) => find(`[data-piece="${square}"] img`),
    board: () => board.current,
  });

  const seen = (square: string) => {
    const index = SQUARES.indexOf(square);
    return side === "b" ? 63 - index : index;
  };
  const place = (square: string) =>
    ({ "--c": seen(square) % 8, "--l": seen(square) >> 3 }) as CSSProperties;

  return (
    <div ref={board} className={styles.plateau}>
      {/* eslint-disable-next-line @next/next/no-img-element -- already at its size */}
      <img src="/chess/dessus/plateau-dessus.webp" alt="" className={styles.bois} />
      <div role="group" aria-label="Échiquier" className={styles.cases}>
        {(side === "b" ? [...SQUARES].reverse() : SQUARES).map((square) => {
          const piece = pieces.find((piece) => piece.square === square);
          const target = targets.find((target) => target.square === square);
          const index = seen(square);
          return (
            <button
              key={square}
              type="button"
              disabled={watching}
              aria-disabled={!canTouch || undefined}
              aria-pressed={square === selected || undefined}
              style={place(square)}
              data-case={square}
              data-lettre={index >= 56 ? square[0] : undefined}
              data-chiffre={index % 8 === 0 && index < 56 ? square[1] : undefined}
              onClick={(event) => {
                // The second press of a double click would put the piece down.
                if (event.detail < 2) onTouch(square);
              }}
              aria-label={[
                square,
                piece ? pieceName(piece.color, piece.type) : "case vide",
                target && (target.takes ? "tu peux prendre" : "tu peux aller ici"),
              ]
                .filter(Boolean)
                .join(", ")}
              className={cn(
                styles.case,
                square === lastMove?.from && styles.depart,
                square === lastMove?.to && styles.dernier,
                inCheck &&
                  piece?.type === "k" &&
                  piece.color === turn &&
                  styles.echec,
                square === selected && styles.choisie,
                target && styles.cible,
                target?.takes && styles.prise,
                square === refused && styles.refuse,
              )}
            />
          );
        })}
        {pieces.map(({ id, square, color, type }) => (
          <span
            key={id}
            aria-hidden
            data-piece={square}
            style={place(square)}
            className={cn(
              styles.piece,
              square === lastMove?.to && styles.bouge,
              square === selected && styles.levee,
            )}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- already at its size */}
            <img src={pieceImage(color, type)} alt="" draggable={false} />
          </span>
        ))}
      </div>
    </div>
  );
}

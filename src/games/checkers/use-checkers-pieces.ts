"use client";

import { useEffect, useState } from "react";

import { playSound } from "@/lib/sounds";

import { encodeBoard } from "./engine/board";
import type { Board, Color } from "./engine/types";
import { follow, track, type TrackedPiece, type Walk } from "./pieces";
import type { CheckersSelection } from "./use-checkers-selection";

/** One slide, as in the style sheet. */
const HOP_MS = 280;
const CROWN_MS = 1_600;

interface Shown {
  board: string;
  pieces: TrackedPiece[];
  walk: Walk | null;
  crowned: { id: number; color: Color } | null;
  /** Squares already walked with the piece in hand, and where it came from. */
  hand: { from: number; walked: number } | null;
}

const isStill = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * The pieces as they are seen: they glide, stop on every square of a chain,
 * and the captured ones leave once the move is over.
 */
export function useCheckersPieces(
  board: Board,
  lastMove: readonly number[],
  { from, pending }: Pick<CheckersSelection, "from" | "pending">,
) {
  const key = encodeBoard(board);
  const [shown, setShown] = useState<Shown>(() => ({
    board: key,
    pieces: track(board),
    walk: null,
    crowned: null,
    hand: null,
  }));

  if (shown.board !== key) {
    const { hand } = shown;
    const walked = hand && hand.from === lastMove[0] ? hand.walked : 0;
    const next = follow(
      shown.pieces,
      board,
      lastMove,
      isStill() ? lastMove.length : walked,
    );
    setShown({ ...next, board: key, crowned: null, hand: null });
  } else if (
    shown.hand?.from !== (from ?? undefined) ||
    (shown.hand && shown.hand.walked !== pending.length)
  ) {
    setShown({
      ...shown,
      hand: from === null ? null : { from, walked: pending.length },
    });
  }

  const { walk, crowned } = shown;

  useEffect(() => {
    if (!walk) return;
    playSound(walk.taken.length > 0 ? "capture" : "pieceMove");
    const timer = window.setTimeout(
      () =>
        setShown((old) => {
          if (old.walk !== walk) return old;
          if (walk.at < walk.path.length - 1) {
            return { ...old, walk: { ...walk, at: walk.at + 1 } };
          }
          const king = old.pieces.find(({ id }) => id === walk.id);
          return {
            ...old,
            walk: null,
            crowned: walk.promoted && king ? king : null,
          };
        }),
      isStill() ? 0 : HOP_MS,
    );
    return () => window.clearTimeout(timer);
  }, [walk]);

  useEffect(() => {
    if (!crowned) return;
    const timer = window.setTimeout(
      () => setShown((old) => ({ ...old, crowned: null })),
      CROWN_MS,
    );
    return () => window.clearTimeout(timer);
  }, [crowned]);

  // Otherwise the first crown waits for its picture.
  useEffect(() => {
    for (const name of ["blanche", "rouge"]) {
      new Image().src = `/checkers/dame-${name}.webp`;
    }
  }, []);

  const pieces: TrackedPiece[] = shown.pieces.map((piece) => {
    if (piece.id === walk?.id) {
      return {
        ...piece,
        square: walk.path[walk.at],
        kind: walk.promoted ? "man" : piece.kind,
      };
    }
    return piece.square === from && pending.length > 0
      ? { ...piece, square: pending[pending.length - 1] }
      : piece;
  });

  return {
    // Always in the same order: a moved element would jump, not glide.
    pieces: [...pieces, ...(walk?.taken ?? [])].sort((a, b) => a.id - b.id),
    lifted: from === null ? null : (shown.pieces.find(({ square }) => square === from)?.id ?? null),
    walking: walk !== null,
    crowned,
  };
}

export type CheckersPieces = ReturnType<typeof useCheckersPieces>;

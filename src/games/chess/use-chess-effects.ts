"use client";

import { useEffect, useRef } from "react";

import { effects, pop, shake, spotOn, squash, topple } from "@/lib/game-effects";
import { playNow, playSpaced, SOUNDS } from "@/lib/game-sounds";

import type { ChessView } from "./chess-match";

/** A piece slides for 280 ms: all starts when it touches its square. */
const LANDS = 270;
const WEIGHTS: Record<string, number> = { p: 0.1, n: 0.4, b: 0.45, r: 0.7, q: 0.9, k: 1 };
const WOOD = { w: ["#fff6e3", "#e3c493", "#ffd54a"], b: ["#4a3f52", "#8b7c93", "#ffd54a"] };
const FELT = "#d9bd8c";

/** The board as it is drawn, from above or in 3D. */
interface Stage {
  /** The middle of a square on the window, and its width. */
  place: (square: string) => { x: number; y: number; u: number } | null;
  image: (square: string) => Element | null;
  board: () => Element | null;
}

/** What is seen and heard of the match. It only reads what just happened. */
export function useChessEffects(view: ChessView, stage: Stage) {
  const shown = useRef(view);

  useEffect(() => {
    const old = shown.current;
    if (old === view) return;
    shown.current = view;
    if (old.epoch !== view.epoch) return;

    if (view.plies === old.plies + 1) return showMove(old, view, stage);
    if (view.selected && view.selected !== old.selected) {
      playSpaced("lift", 60, SOUNDS.lift);
      pop(stage.image(view.selected), 1.09, 170);
    }
    if (view.refused && view.refused !== old.refused) playNow(SOUNDS.refuse);
  }, [view, stage]);
}

function showMove(old: ChessView, { pieces, snapshot }: ChessView, { place, image, board }: Stage) {
  const { lastMove, inCheck, attackers, isCheckmate, turn } = snapshot;
  if (!lastMove) return;
  const { to, color, promotion } = lastMove;
  const mover = pieces.find(({ square }) => square === to);
  // A pawn that becomes a queen still lands as a pawn.
  const type = old.pieces.find(({ id }) => id === mover?.id)?.type ?? "p";
  const weight = WEIGHTS[type];
  const taken = old.pieces.find(({ id }) => !pieces.some((piece) => piece.id === id));
  const rook = pieces.find(
    (piece) =>
      piece !== mover && old.pieces.some(({ id, square }) => id === piece.id && square !== piece.square),
  );

  const at = place(to);
  if (at) {
    effects.land(at.x, at.y, at.u, taken ? "#e9d6b4" : FELT, LANDS, 6 + Math.round(weight * 6));
  }
  squash(image(to), LANDS);

  if (taken) {
    playNow(SOUNDS.pieceTaken(weight), LANDS - 30);
    const from = place(taken.square);
    const tray = document.querySelector(`[data-pris="${color}"] img:last-of-type`);
    if (from) {
      const { x, y, u } = from;
      effects.sparks(x, y, u * 0.82, 7 + Math.round(WEIGHTS[taken.type] * 9), WOOD[taken.color], LANDS);
      effects.ring(x, y, u * 0.42, u * 0.42, "#ff8d7d", 420, LANDS);
      if (tray) {
        const end = spotOn(tray);
        effects.trail(x, y, end.x, end.y, u * 0.8, 480, undefined, LANDS);
      }
    }
    pop(tray, 1.9, 320, LANDS + 260);
  } else {
    playNow(SOUNDS.piece(weight), LANDS);
  }

  if (rook) {
    const beside = place(rook.square);
    if (beside) effects.land(beside.x, beside.y, beside.u, FELT, LANDS + 120, 10);
    squash(image(rook.square), LANDS + 120);
    playNow(SOUNDS.piece(WEIGHTS.r), LANDS + 120);
  }

  if (promotion) {
    if (at) {
      effects.burst(at.x, at.y - at.u * 0.1, at.u, 16, undefined, LANDS);
      effects.ring(at.x, at.y, at.u * 0.5, at.u * 0.5, undefined, 620, LANDS);
    }
    pop(image(to), 1.28, 380, LANDS);
    playNow(SOUNDS.crown, LANDS + 90);
  }

  const king = inCheck && pieces.find((piece) => piece.type === "k" && piece.color === turn);
  if (!king) return;
  const when = LANDS + 110;
  playNow(SOUNDS.check, when);
  const target = place(king.square);
  if (target) {
    for (const square of attackers) {
      const from = place(square);
      if (from) {
        effects.ray(from.x, from.y, target.x, target.y, target.u, isCheckmate ? 760 : 900, when);
      }
    }
    effects.ring(target.x, target.y, target.u * 0.55, target.u * 0.55, "#ff6a4f", 560, when + 130);
  }
  if (isCheckmate) {
    topple(image(king.square), when);
    playNow(SOUNDS.mate, when - 15);
    shake(board(), 4, when + 425);
  }
}

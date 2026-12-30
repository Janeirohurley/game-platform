"use client";

import { useEffect, useRef, type RefObject } from "react";

import { effects, GOLD, pop, shake, spotOn, squash } from "@/lib/game-effects";
import { playNow, playSpaced, SOUNDS } from "@/lib/game-sounds";

import type { CheckersPieces } from "./use-checkers-pieces";
import type { CheckersSelection } from "./use-checkers-selection";

/** A piece slides for 280 ms: all starts when it touches its square. */
const LANDS = 260;
const PIECES = {
  white: ["#fffaf0", "#e8dcc4", GOLD],
  black: ["#e02a22", "#ff8d7d", GOLD],
};
const DUST = "#e2cda4";

/** What is seen and heard of the board. It only reads what just happened. */
export function useCheckersEffects(
  root: RefObject<HTMLElement | null>,
  { walk, lifted }: CheckersPieces,
  { pending, sent, rejected }: CheckersSelection,
) {
  useEffect(() => {
    const board = root.current;
    if (!walk || !board) return;
    const at = spotOf(board, walk.path[walk.at]);
    if (walk.at < walk.path.length - 1) return hopOn(at);

    const { taken } = walk;
    const count = taken.length;
    effects.land(at.x, at.y, at.u, DUST, LANDS);
    squash(bodyOf(board, walk.id), LANDS);
    if (count === 0) {
      playNow(SOUNDS.token(), LANDS);
    } else {
      playNow(SOUNDS.tokensTaken(count), LANDS - 60);
      const tray = board.querySelector(`[data-pris="${taken[0].color}"]`)!;
      const end = spotOn(tray.querySelector("li:last-child") ?? tray);
      taken.forEach(({ square, color }, index) => {
        const { x, y, u } = spotOf(board, square);
        const when = LANDS - 60 + index * 110;
        effects.sparks(x, y, u * 0.85, 12, PIECES[color], when);
        effects.ring(x, y, u * 0.44, u * 0.4, "#ff8d7d", 440, when);
        effects.trail(x, y, end.x, end.y, u * 0.8, 480, GOLD, when);
      });
      // The piece is in the tray only once the move is over.
      window.setTimeout(() => pop(tray.querySelector("li:last-child img"), 1.22, 300), LANDS + 260);
      if (count > 1) {
        const { x, y, u } = spotOf(board, taken[count - 1].square);
        effects.words(x, y, u, `+${count}`, LANDS + 40);
        shake(board, 1.5 + count, LANDS);
      }
    }
    if (walk.promoted) {
      effects.burst(at.x, at.y - at.u * 0.12, at.u, 16, undefined, LANDS + 40);
      effects.ring(at.x, at.y, at.u * 0.5, at.u * 0.46, GOLD, 620, LANDS + 40);
      playNow(SOUNDS.crown, LANDS + 90);
    }
  }, [root, walk]);

  // A chain walked by hand, one square after the other.
  const jumps = sent ? 0 : pending.length;
  const landed = jumps > 0 ? pending[jumps - 1] : null;
  useEffect(() => {
    if (landed !== null && root.current) hopOn(spotOf(root.current, landed));
  }, [root, landed]);

  const known = useRef(lifted);
  useEffect(() => {
    if (known.current === lifted) return;
    known.current = lifted;
    if (lifted === null || !root.current) return;
    playSpaced("lift", 60, SOUNDS.lift);
    pop(bodyOf(root.current, lifted), 1.07, 160);
  }, [root, lifted]);

  useEffect(() => {
    if (rejected !== null) playNow(SOUNDS.refuse);
  }, [rejected]);
}

const spotOf = (board: Element, square: number) =>
  spotOn(board.querySelector(`[data-case="${square}"]`)!);
const bodyOf = (board: Element, id: number) =>
  board.querySelector(`[data-pion="${id}"] img:last-child`);

/** In the middle of a chain: the piece lands, then leaves again. */
function hopOn({ x, y, u }: { x: number; y: number; u: number }) {
  effects.land(x, y, u, DUST, LANDS, 7);
  playNow(SOUNDS.token(0.85), LANDS);
}

"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { BACK_MS } from "./components/dice-view";
import type { ThrowResult } from "./components/dice-physics";
import { positionsOf, walkBetween, type Positions, type Walk } from "./pieces";
import type { Player } from "./types/game";

/** One cell, as in the style sheet. */
export const STEP_MS = 170;
/** Time to read that nothing can move. */
const NOTHING_MS = 1_300;
/** Time to read that the throw does not count. */
const INVALID_MS = 1_500;
/** A hand that never throws: the press lasts 4 s, its answer 2.5 s. */
const HAND_MS = 7_000;

interface Throw {
  player: string;
  /** Null: the die leans, the throw does not count. */
  value: number | null;
  /** Nothing can be played with it. */
  nothing: boolean;
  /** Too many throws that do not count: the turn passes. */
  passes?: boolean;
  /** What the die does on the board. */
  thrown?: ThrowResult;
}

interface Roll extends Throw {
  rolling: boolean;
}

/** The die shaken in its card, before it is thrown. */
interface Hand {
  player: string;
  /** From 0 to 1, read at any time. */
  power: () => number;
}

interface Shown {
  key: string;
  /** Where the pawns really are. */
  target: Positions;
  /** Where they are seen. */
  seen: Positions;
  walk: Walk | null;
  roll: Roll | null;
  hand: Hand | null;
  /** The die is on the board; `back`: it returns to its card. */
  out: Throw | null;
  back: boolean;
  /** The last number the die showed. */
  face: number;
  /** The last move, until the next roll. */
  last:
    | (Pick<Walk, "player" | "piece" | "from" | "taken" | "six"> & { finished: boolean })
    | null;
}

export const isStill = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * What the eye follows: the die rolls, then the pawn walks cell by cell, then
 * the captured ones and the die go back. The game itself is already further on; it only
 * waits to be shown.
 */
export function useLudoShow(
  players: readonly Player[],
  finishedPosition: number,
  dice: number | null,
) {
  const target = positionsOf(players);
  const key = Object.entries(target).join();
  const [shown, setShown] = useState<Shown>(() => ({
    key,
    target,
    seen: target,
    walk: null,
    roll: null,
    hand: null,
    out: null,
    back: false,
    face: dice ?? 6,
    last: null,
  }));

  if (shown.key !== key) {
    const walk = walkBetween(shown.target, players);
    setShown({
      ...shown,
      key,
      target,
      seen: walk ? shown.target : target,
      walk: walk && isStill() ? { ...walk, path: walk.path.slice(-1) } : walk,
      // A die still in the air has been played: it is down.
      roll: null,
      face: shown.roll?.value ?? dice ?? shown.face,
      last: null,
    });
  } else if (shown.out && !shown.back && !shown.walk && !shown.roll && dice === null) {
    // Its number is played, or lost.
    setShown({ ...shown, back: true });
  }

  const { walk, roll, hand, out, back } = shown;

  useEffect(() => {
    if (!hand && !back) return;
    const timer = window.setTimeout(
      () =>
        setShown((old) =>
          old.hand !== hand || old.out !== out || old.back !== back
            ? old
            : back
              ? { ...old, out: null, back: false }
              : { ...old, hand: null },
        ),
      back ? BACK_MS : HAND_MS,
    );
    return () => window.clearTimeout(timer);
  }, [hand, out, back]);

  useEffect(() => {
    if (!walk) return;
    const still = isStill();
    const timer = window.setTimeout(
      () => {
        const [next, ...path] = walk.path;
        if (next !== undefined) {
          setShown((old) =>
            old.walk === walk
              ? { ...old, seen: { ...old.seen, [walk.piece]: next }, walk: { ...walk, path } }
              : old,
          );
          return;
        }
        setShown((old) =>
          old.walk === walk
            ? {
                ...old,
                seen: old.target,
                walk: null,
                last: {
                  player: walk.player,
                  piece: walk.piece,
                  from: walk.from,
                  taken: walk.taken,
                  six: walk.six,
                  finished: old.target[walk.piece] === finishedPosition,
                },
              }
            : old,
        );
      },
      still || walk.path.length === 0 ? 0 : STEP_MS,
    );
    return () => window.clearTimeout(timer);
  }, [walk, finishedPosition]);

  /** What waits for the die to stop. */
  const settle = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (!roll) return;
    const timer = window.setTimeout(
      () => {
        if (roll.rolling) {
          settle.current?.();
          settle.current = null;
        }
        setShown((old) =>
          old.roll !== roll
            ? old
            : roll.rolling
              ? { ...old, face: roll.value ?? old.face, roll: { ...roll, rolling: false } }
              : { ...old, roll: null },
        );
      },
      roll.rolling
        ? isStill()
          ? 0
          : (roll.thrown?.seconds ?? 0) * 1_000
        : roll.value === null
          ? INVALID_MS
          : roll.nothing
            ? NOTHING_MS
            : 0,
    );
    return () => window.clearTimeout(timer);
  }, [roll]);

  /** Shows a roll whose value is already decided. */
  const throwDice = useCallback(
    (next: Throw, onSettled?: () => void) => {
      settle.current = onSettled ?? null;
      setShown((old) => ({
        ...old,
        roll: { ...next, rolling: true },
        hand: null,
        out: next.thrown && !isStill() ? next : null,
        back: false,
        last: null,
      }));
    },
    [],
  );

  /** Shaken in the card of a player, or put down again. */
  const shakeDice = useCallback(
    (next: Hand | null) => setShown((old) => ({ ...old, hand: next })),
    [],
  );

  /** A new game: whatever is in the air does not count. */
  const reset = useCallback(() => {
    settle.current = null;
    setShown((old) => ({ ...old, roll: null, hand: null, out: null, back: false, last: null }));
  }, []);

  return {
    seen: shown.seen,
    walk,
    roll,
    hand,
    out,
    back,
    face: shown.face,
    last: shown.last,
    busy: walk !== null || roll !== null || back,
    throwDice,
    shakeDice,
    reset,
  };
}

export type LudoShow = ReturnType<typeof useLudoShow>;

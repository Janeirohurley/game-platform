"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { playSound } from "@/lib/sounds";

import { positionsOf, walkBetween, type Positions, type Walk } from "./pieces";
import type { Player } from "./types/game";

/** One cell, as in the style sheet. */
const STEP_MS = 170;
const ROLL_MS = 600;
/** Time to read that nothing can move. */
const NOTHING_MS = 1_300;

interface Roll {
  player: string;
  value: number;
  /** Nothing can be played with it. */
  nothing: boolean;
  rolling: boolean;
}

interface Shown {
  key: string;
  /** Where the pawns really are. */
  target: Positions;
  /** Where they are seen. */
  seen: Positions;
  walk: Walk | null;
  roll: Roll | null;
  /** The last number the die showed. */
  face: number;
  /** The last move, until the next roll. */
  last: Pick<Walk, "player" | "taken" | "six"> & { finished: boolean } | null;
}

const isStill = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * What the eye follows: the die rolls, then the pawn walks cell by cell, then
 * the captured ones go back. The game itself is already further on; it only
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
  }

  const { walk, roll } = shown;

  useEffect(() => {
    if (!walk) return;
    const still = isStill();
    const timer = window.setTimeout(
      () => {
        const [next, ...path] = walk.path;
        if (next !== undefined) {
          playSound("pieceMove");
          setShown((old) =>
            old.walk === walk
              ? { ...old, seen: { ...old.seen, [walk.piece]: next }, walk: { ...walk, path } }
              : old,
          );
          return;
        }
        if (walk.taken.length > 0) playSound("capture");
        setShown((old) =>
          old.walk === walk
            ? {
                ...old,
                seen: old.target,
                walk: null,
                last: {
                  player: walk.player,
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
              ? { ...old, face: roll.value, roll: { ...roll, rolling: false } }
              : { ...old, roll: null },
        );
      },
      roll.rolling ? (isStill() ? 0 : ROLL_MS) : roll.nothing ? NOTHING_MS : 0,
    );
    return () => window.clearTimeout(timer);
  }, [roll]);

  /** Shows a roll whose value is already decided. */
  const throwDice = useCallback(
    (next: Omit<Roll, "rolling">, onSettled?: () => void) => {
      playSound("diceRoll");
      settle.current = onSettled ?? null;
      setShown((old) => ({ ...old, roll: { ...next, rolling: true }, last: null }));
    },
    [],
  );

  /** A new game: whatever is in the air does not count. */
  const reset = useCallback(() => {
    settle.current = null;
    setShown((old) => ({ ...old, roll: null, last: null }));
  }, []);

  return {
    seen: shown.seen,
    walk,
    roll,
    face: shown.face,
    last: shown.last,
    busy: walk !== null || roll !== null,
    throwDice,
    reset,
  };
}

export type LudoShow = ReturnType<typeof useLudoShow>;

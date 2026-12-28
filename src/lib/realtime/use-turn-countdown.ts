"use client";

import { useEffect, useState } from "react";

/** Whole seconds left in a turn, never below zero. */
export function secondsLeft(elapsedMs: number, durationMs: number): number {
  return Math.ceil(Math.max(0, durationMs - Math.max(0, elapsedMs)) / 1_000);
}

/**
 * The seconds left to the current player, or null without a limit.
 *
 * The browser cannot read the clock of the server: a new `turn` (its
 * deadline moves on every roll and every turn) restarts a local count.
 * Joining in the middle of a turn starts at full; the server still decides.
 */
export function useTurnSeconds(
  durationMs: number,
  turn: string | number,
): number | null {
  const [state, setState] = useState({ turn, left: secondsLeft(0, durationMs) });

  useEffect(() => {
    if (durationMs <= 0) return;
    const start = Date.now();
    const tick = () =>
      setState({ turn, left: secondsLeft(Date.now() - start, durationMs) });
    tick();
    const id = window.setInterval(tick, 500);
    return () => window.clearInterval(id);
  }, [durationMs, turn]);

  if (durationMs <= 0) return null;
  return state.turn === turn ? state.left : secondsLeft(0, durationMs);
}

"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { positionKey } from "./engine/board";
import { legalMoves } from "./engine/rules";
import type { GameState, Move } from "./engine/types";

/**
 * Board interaction, shared by the local and online views.
 *
 * Captures can chain, and two different chains may end on the same
 * square, so a destination alone does not identify a move. The player
 * therefore walks the path one landing square at a time: each click
 * narrows the candidate moves until exactly one path is complete, which
 * is then committed. Simple moves complete on the first click.
 *
 * The hook only ever *proposes* a move through `onCommit`. It never
 * mutates game state — that belongs to the local reducer or, online, to
 * the server.
 */

export interface CheckersSelection {
  /** Currently selected origin square, or null. */
  from: number | null;
  /** Landing squares already chosen; the whole path once it is `sent`. */
  pending: readonly number[];
  /** The move left, and its answer is awaited. */
  sent: boolean;
  /** Moves still compatible with the path walked so far. */
  candidates: readonly Move[];
  /** Squares that can be clicked next, mapped to nothing but membership. */
  targets: ReadonlySet<number>;
  /** Squares holding a piece the player may pick up right now. */
  movableFrom: ReadonlySet<number>;
  /** Pieces the turn must capture; 0 without a capture. */
  mustTake: number;
  /** Set when the last click was rejected — drives the invalid-move hint. */
  rejected: number | null;
  select: (square: number) => void;
  reset: () => void;
}

interface Choice {
  /** The position it was made on: on any other it is worth nothing. */
  position: string;
  from: number | null;
  pending: readonly number[];
  sent: boolean;
  rejected: number | null;
}

const NOTHING: Choice = {
  position: "",
  from: null,
  pending: [],
  sent: false,
  rejected: null,
};

/** A move the server never answered is given back to the player. */
const ANSWER_MS = 3_000;

export function useCheckersSelection(
  state: GameState,
  canPlay: boolean,
  onCommit: (move: Move) => void,
): CheckersSelection {
  const [choice, setChoice] = useState(NOTHING);
  const position = positionKey(state.board, state.turn);

  // Not my turn any more, or cut off: nothing stays chosen for later.
  if (!canPlay && choice !== NOTHING) setChoice(NOTHING);
  const { from, pending, sent, rejected } =
    canPlay && choice.position === position ? choice : NOTHING;

  /** What the side to move may actually play — mandatory captures included. */
  const moves = useMemo(
    () => (canPlay && !sent ? legalMoves(state) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the state is a new object at every tick of the clock
    [position, canPlay, sent],
  );
  const movableFrom = useMemo(
    () => new Set(moves.map((move) => move.from)),
    [moves],
  );
  const candidates = moves.filter(
    (move) =>
      move.from === from &&
      pending.every((step, index) => move.path[index] === step),
  );
  const targets = new Set(candidates.map(({ path }) => path[pending.length]));

  useEffect(() => {
    if (!sent) return;
    const timer = window.setTimeout(() => setChoice(NOTHING), ANSWER_MS);
    return () => window.clearTimeout(timer);
  }, [sent]);

  const reset = useCallback(() => setChoice(NOTHING), []);

  const select = (square: number) => {
    if (!canPlay || sent) return;
    const next = { ...NOTHING, position };

    // Before the pieces: a circular capture ends where it started.
    if (targets.has(square)) {
      const path = [...pending, square];
      const complete = candidates.find(
        (move) =>
          move.path.length === path.length &&
          move.path.every((step, index) => step === path[index]),
      );
      setChoice({ ...next, from, pending: path, sent: Boolean(complete) });
      if (complete) onCommit(complete);
      return;
    }

    // Clicking the selected piece again cancels the selection.
    if (square === from && pending.length === 0) return reset();

    if (movableFrom.has(square)) return setChoice({ ...next, from: square });

    setChoice(
      // In the middle of a chain the jumps already chosen are kept.
      pending.length > 0
        ? { ...next, from, pending, rejected: square }
        : { ...next, rejected: square },
    );
  };

  return {
    from,
    pending,
    sent,
    candidates,
    targets,
    movableFrom,
    mustTake: moves[0]?.captures.length ?? 0,
    rejected,
    select,
    reset,
  };
}

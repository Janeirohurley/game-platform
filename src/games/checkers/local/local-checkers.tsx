"use client";

import { useEffect, useState } from "react";

import { LocalFrame } from "@/components/game-frame/local-frame";
import { playSound } from "@/lib/sounds";

import { endCard } from "../components/cards";
import { CheckersFrame } from "../components/checkers-frame";
import { SIDES } from "../labels";
import { useCheckersView } from "../use-checkers-view";
import { useLocalCheckers } from "./use-local-checkers";

const NAMES = { white: SIDES.white.name, black: SIDES.black.name };

/**
 * Two players, one device, no server.
 *
 * The board is always shown from White's side: on a shared screen a
 * board that flips every turn is disorienting, and both players sit in
 * front of the same screen anyway.
 */
export function LocalCheckers() {
  const { state, lastMove, play, reset, durationMs } = useLocalCheckers();
  const [paused, setPaused] = useState(false);

  const { outcome } = state;
  const playing = outcome.kind === "playing";
  const view = useCheckersView({
    state,
    playing,
    canPlay: playing,
    lastMove,
    orientation: "white",
    viewer: "both",
    names: NAMES,
    onMove: play,
  });
  const over = !playing && !view.walking;

  useEffect(() => {
    if (over && outcome.kind === "win") playSound("win");
  }, [over, outcome.kind]);

  return (
    <LocalFrame
      frame={CheckersFrame}
      slug="checkers"
      paused={paused}
      onPause={setPaused}
      onRestart={reset}
      keepsGame
      end={
        over
          ? endCard(
              {
                winner: outcome.kind === "win" ? outcome.winner : null,
                reason: outcome.reason,
              },
              { board: state.board, durationMs },
            )
          : null
      }
      players={(["white", "black"] as const).map((side) => ({
        id: side,
        name: NAMES[side],
        ...view.seat(side),
      }))}
      actions={[view.action]}
      card={view.card}
    >
      {view.board}
    </LocalFrame>
  );
}

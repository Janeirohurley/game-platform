"use client";

import { useState } from "react";

import { LocalFrame } from "@/components/game-frame/local-frame";
import { useEndSeen } from "@/components/game-frame/mood";

import { endCard } from "../components/cards";
import { CheckersFrame } from "../components/checkers-frame";
import { opponentOf } from "../engine/board";
import { SIDES } from "../labels";
import { useCheckersView } from "../use-checkers-view";
import { useComputerTurn, useLocalCheckers } from "./use-local-checkers";

const COLORS = { white: SIDES.white.name, black: SIDES.black.name };

/**
 * Two players on one device, or one against the computer. No server.
 *
 * For two, the board is always shown from White's side: on a shared screen
 * a board that flips every turn is disorienting, and both players sit in
 * front of the same screen anyway.
 */
export function LocalCheckers() {
  const game = useLocalCheckers();
  const { computer, state, lastMove, play, reset, durationMs } = game;
  const [paused, setPaused] = useState(false);

  const { outcome } = state;
  const playing = outcome.kind === "playing";
  const me = computer && opponentOf(computer.side);
  const names = computer
    ? { ...COLORS, [opponentOf(computer.side)]: "Toi", [computer.side]: "L’ordinateur" }
    : COLORS;
  const view = useCheckersView({
    state,
    playing,
    canPlay: playing && state.turn !== computer?.side,
    lastMove,
    orientation: me ?? "white",
    viewer: me ?? "both",
    names,
    onMove: play,
  });
  useComputerTurn(game, !view.walking && !paused);
  const over = useEndSeen(!playing && !view.walking);

  return (
    <LocalFrame
      frame={CheckersFrame}
      slug="checkers"
      paused={paused}
      onPause={setPaused}
      onRestart={reset}
      keepsGame
      end={
        over && !playing
          ? endCard(
              {
                winner: outcome.kind === "win" ? outcome.winner : null,
                reason: outcome.reason,
              },
              {
                board: state.board,
                durationMs,
                ...(me && { names, viewer: me }),
              },
            )
          : null
      }
      players={(["white", "black"] as const).map((side) => ({
        id: side,
        name: side === computer?.side ? "Ordinateur" : names[side],
        ...view.seat(side),
      }))}
      actions={[view.action]}
      card={view.card}
    >
      {view.board}
    </LocalFrame>
  );
}

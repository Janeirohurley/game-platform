"use client";

import { useCallback, useState } from "react";

import {
  Announcement,
  TurnMessage,
} from "@/components/game-frame/game-frame";
import { LocalFrame } from "@/components/game-frame/local-frame";

import { CheckersBoard } from "../components/checkers-board";
import { INVALID_HINT, outcomeText, SIDES } from "../labels";
import { countPieces } from "../engine/board";
import { useCheckersSelection } from "../use-checkers-selection";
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
  const { state, lastMove, play, reset } = useLocalCheckers();
  const [paused, setPaused] = useState(false);

  const playing = state.outcome.kind === "playing";
  const { from, pending, targets, movableFrom, rejected, select, reset: clearSelection } =
    useCheckersSelection(state, playing, play);

  const handleReset = useCallback(() => {
    clearSelection();
    reset();
  }, [clearSelection, reset]);

  return (
    <LocalFrame
      slug="checkers"
      paused={paused}
      onPause={setPaused}
      onRestart={handleReset}
      keepsGame
      end={playing ? null : outcomeText(state.outcome, NAMES)}
      players={(["white", "black"] as const).map((side) => ({
        id: side,
        name: NAMES[side],
        info: `${countPieces(state.board, side)} pièces`,
        color: SIDES[side].color,
        active: playing && state.turn === side,
      }))}
      announcement={
        rejected !== null && <Announcement>{INVALID_HINT}</Announcement>
      }
      bottom={<TurnMessage>Aux {SIDES[state.turn].name} de jouer</TurnMessage>}
    >
      <CheckersBoard
        board={state.board}
        orientation="white"
        from={from}
        pending={pending}
        targets={targets}
        movableFrom={movableFrom}
        rejected={rejected}
        lastMove={lastMove}
        disabled={!playing}
        onSelect={select}
      />
    </LocalFrame>
  );
}

"use client";

import { useState } from "react";

import type { FrameAction } from "@/components/game-frame/game-frame";
import { RulesCard, RulesIcon } from "@/components/game-frame/wooden-frame";

import { RULES } from "./components/cards";
import { WoodenBoard } from "./components/wooden-board";
import { DRAW_IDLE_PLIES } from "./engine/rules";
import type { Color, GameState, Move } from "./engine/types";
import { piecesText, SIDES, turnMessage } from "./labels";
import { useCheckersPieces } from "./use-checkers-pieces";
import { useCheckersSelection } from "./use-checkers-selection";

/** What the two views share: the board, the seats, the messages, the rules. */
export function useCheckersView({
  state,
  playing,
  canPlay,
  lastMove,
  orientation,
  viewer,
  names,
  secondsLeft = null,
  onMove,
}: {
  state: GameState;
  playing: boolean;
  canPlay: boolean;
  lastMove: readonly number[];
  orientation: Color;
  /** « both » on one device, null for a spectator. */
  viewer: Color | "both" | null;
  names: Record<Color, string>;
  secondsLeft?: number | null;
  onMove: (move: Move) => void;
}) {
  const [rules, setRules] = useState(false);
  const [walking, setWalking] = useState(false);
  const selection = useCheckersSelection(state, canPlay && !walking, onMove);
  const shown = useCheckersPieces(state.board, lastMove, selection);
  const moving = shown.walk !== null;
  if (moving !== walking) setWalking(moving);

  /** Who carries the message: a new king is announced by who made it. */
  const speaker =
    state.outcome.kind === "win"
      ? state.outcome.winner
      : (shown.crowned?.color ?? state.turn);

  const seat = (side: Color) => {
    const mine = state.board.filter((piece) => piece?.color === side);
    const kings = mine.filter((piece) => piece?.kind === "king").length;
    return {
      side,
      near: side === orientation,
      color: SIDES[side].color,
      info: piecesText(mine.length - kings, kings),
      // Over: the last word stays until the window of the end.
      active: side === speaker,
      secondsLeft: shown.crowned ? null : secondsLeft,
      message:
        side !== speaker || (!playing && moving)
          ? undefined
          : !playing
            ? { title: "Partie finie", text: "Bravo à vous deux" }
            : turnMessage({
              side,
              who:
                viewer === "both"
                  ? "shared"
                  : side === viewer
                    ? "mine"
                    : "theirs",
              name: names[side],
              watching: viewer === null,
              crowned: Boolean(shown.crowned),
              sent: selection.sent,
              mustTake: selection.mustTake,
              origins: selection.movableFrom.size,
              chosen: selection.from !== null,
              jumps: selection.pending.length,
              choices: selection.candidates.length,
              refused: selection.rejected !== null,
              pliesLeft: DRAW_IDLE_PLIES - state.idlePlies,
            }),
    };
  };

  return {
    seat,
    walking: moving,
    action: {
      label: "Les règles",
      icon: RulesIcon,
      onClick: () => setRules(true),
    } satisfies FrameAction,
    card: rules && <RulesCard rules={RULES} onClose={() => setRules(false)} />,
    board: (
      <WoodenBoard
        board={state.board}
        orientation={orientation}
        selection={selection}
        shown={shown}
        lastMove={lastMove}
        canPlay={canPlay && !walking}
        watching={viewer === null}
      />
    ),
  };
}

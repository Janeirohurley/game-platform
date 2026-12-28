"use client";

import type { Room } from "@colyseus/sdk";

import {
  Announcement,
  TurnMessage,
} from "@/components/game-frame/game-frame";
import { OnlineFrame } from "@/components/realtime/match";

import { CheckersBoard } from "../components/checkers-board";
import { countPieces } from "../engine/board";
import { INVALID_HINT, outcomeText, ROOM_REASONS, SIDES } from "../labels";
import { useCheckersSelection } from "../use-checkers-selection";
import { useOnlineCheckers } from "./use-online-checkers";

/**
 * Online board.
 *
 * The server owns the game: this view renders what it synchronizes and
 * sends move intents back. Local legality checks exist only to highlight
 * squares — they are a convenience, never an authority.
 */
export function CheckersRoomView({
  room,
  viewerUserId,
}: {
  room: Room;
  viewerUserId: string;
}) {
  const {
    state,
    viewerColor,
    canPlay,
    labels,
    lastMove,
    turnSecondsLeft,
    roomReason,
    sendMove,
  } = useOnlineCheckers(room, viewerUserId);

  const { from, pending, targets, movableFrom, rejected, select } =
    useCheckersSelection(state, canPlay, sendMove);

  const { outcome } = state;
  const result = outcomeText(outcome, labels);

  return (
    <OnlineFrame
      playerDetails={(_, seat) => {
        const side = seat === 0 ? "white" : "black";
        return {
          color: SIDES[side].color,
          info: `${SIDES[side].name} · ${countPieces(state.board, side)} pièces`,
          active: state.turn === side,
          secondsLeft: turnSecondsLeft || null,
        };
      }}
      end={
        result && {
          title:
            outcome.kind === "win" && outcome.winner === viewerColor
              ? "Bien joué !"
              : result.title,
          text: ROOM_REASONS[roomReason] ?? result.text,
        }
      }
      announcement={
        rejected !== null && <Announcement>{INVALID_HINT}</Announcement>
      }
      bottom={
        <TurnMessage>
          {canPlay ? "À toi de jouer" : `Au tour de ${labels[state.turn]}`}
        </TurnMessage>
      }
    >
      <CheckersBoard
        board={state.board}
        orientation={viewerColor ?? "white"}
        from={from}
        pending={pending}
        targets={targets}
        movableFrom={movableFrom}
        rejected={rejected}
        lastMove={lastMove}
        disabled={!canPlay}
        onSelect={select}
      />
    </OnlineFrame>
  );
}

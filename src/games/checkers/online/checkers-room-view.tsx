"use client";

import { useEffect } from "react";
import type { Room } from "@colyseus/sdk";

import { OnlineFrame } from "@/components/realtime/match";
import { useMatch } from "@/components/realtime/match/match-context";
import { playSound } from "@/lib/sounds";

import { endCard } from "../components/cards";
import { CheckersFrame } from "../components/checkers-frame";
import { useCheckersView } from "../use-checkers-view";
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
  const { connection, lobby } = useMatch();
  const online = useOnlineCheckers(room, viewerUserId);
  const { state, viewerColor, labels, end } = online;
  // Cut off, a move would be lost: nothing can be chosen until the return.
  const linked =
    connection.status === "connected" || connection.status === "degraded";

  const view = useCheckersView({
    state,
    playing: !end,
    canPlay: online.canPlay && linked,
    lastMove: online.lastMove,
    orientation: viewerColor ?? "white",
    viewer: viewerColor,
    names: labels,
    secondsLeft: online.turnSecondsLeft || null,
    onMove: online.sendMove,
  });

  const won = end !== null && end.winner === viewerColor;
  useEffect(() => {
    if (won) playSound("win");
  }, [won]);

  return (
    <OnlineFrame
      frame={CheckersFrame}
      playerDetails={(_, seat) => view.seat(seat === 0 ? "white" : "black")}
      end={
        end && {
          ...endCard(end, {
            board: state.board,
            durationMs: online.endedAt - lobby.startedAt,
            names: labels,
            viewer: viewerColor,
          }),
          wait: view.walking,
        }
      }
      actions={[view.action]}
      card={view.card}
    >
      {view.board}
    </OnlineFrame>
  );
}

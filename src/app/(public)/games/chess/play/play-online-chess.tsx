"use client";

import { MatchScreen, PlayOnline } from "@/components/realtime/match";
import { ChessRoomView } from "@/games/chess/online/chess-room-view";

interface PlayOnlineChessProps {
  gameId: string;
  allowedPlayerCounts: readonly number[];
  viewerUserId: string;
}

/**
 * Chess' online entry point.
 *
 * It used to open a table on mount, like Checkers and Rally once did: a
 * visitor could neither see the open tables nor ask for a quick game.
 */
export function PlayOnlineChess({
  gameId,
  allowedPlayerCounts,
  viewerUserId,
}: PlayOnlineChessProps) {
  return (
    <PlayOnline
      gameId={gameId}
      viewerUserId={viewerUserId}
      allowedPlayerCounts={allowedPlayerCounts}
      backHref="/games/chess/play"
      backLabel="Retour aux échecs"
      renderRoom={({ room, joinMode, onRoomReconnected, onLeft }) => (
        <MatchScreen
          room={room}
          gameId={gameId}
          viewerUserId={viewerUserId}
          joinMode={joinMode}
          onRoomReconnected={onRoomReconnected}
          backHref="/games/chess/play"
          backLabel="Retour aux échecs"
          onLeft={onLeft}
        >
          <ChessRoomView room={room} viewerUserId={viewerUserId} />
        </MatchScreen>
      )}
    />
  );
}

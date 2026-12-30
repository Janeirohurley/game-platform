"use client";

import dynamic from "next/dynamic";
import type { ComponentType } from "react";
import type { Room } from "@colyseus/sdk";

import { GameLoading } from "@/components/game-frame/game-loading";

type OnlineView = ComponentType<{ room: Room; viewerUserId: string }>;

/**
 * The online view of each game: the one thing its table does not share. Only
 * the game being played is downloaded. Next wants the options of `dynamic`
 * written each time, not shared in a variable.
 */
export const ONLINE_VIEWS: Record<string, OnlineView> = {
  ludo: dynamic(
    () => import("./ludo/online/ludo-room-view").then((m) => m.LudoRoomView),
    { ssr: false, loading: () => <GameLoading /> },
  ),
  checkers: dynamic(
    () =>
      import("./checkers/online/checkers-room-view").then(
        (m) => m.CheckersRoomView,
      ),
    { ssr: false, loading: () => <GameLoading /> },
  ),
  chess: dynamic(
    () => import("./chess/online/chess-room-view").then((m) => m.ChessRoomView),
    { ssr: false, loading: () => <GameLoading /> },
  ),
  rally: dynamic(
    () => import("./rally/online/rally-room-view").then((m) => m.RallyRoomView),
    { ssr: false, loading: () => <GameLoading /> },
  ),
  tetris: dynamic(
    () =>
      import("./tetris/online/tetris-room-view").then((m) => m.TetrisRoomView),
    { ssr: false, loading: () => <GameLoading /> },
  ),
  ikibuguzo: dynamic(
    () =>
      import("./ikibuguzo/online/ikibuguzo-room-view").then(
        (m) => m.IkibuguzoRoomView,
      ),
    { ssr: false, loading: () => <GameLoading /> },
  ),
};

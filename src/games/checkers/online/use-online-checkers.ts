"use client";

import { useCallback, useEffect, useState } from "react";
import type { Room } from "@colyseus/sdk";

import { createInitialBoard, decodeBoard } from "../engine/board";
import type { Color, GameState, Move } from "../engine/types";
import { SIDES, type CheckersEnd, type EndReason } from "../labels";

interface CheckersRoomState {
  board?: string;
  turnColor?: string;
  currentTurn?: string;
  turnSecondsLeft?: number;
  idlePlies?: number;
  outcome?: string;
  outcomeReason?: string;
  winnerUserId?: string;
  players?: Map<string, { userId: string; name: string; color: string; seat: number }>;
}

export interface OnlineCheckers {
  /** Engine view of the server's authoritative board. */
  state: GameState;
  /** The colour the viewer plays or will play; null for a spectator. */
  viewerColor: Color | null;
  /** True when it is the viewer's turn and the game is running. */
  canPlay: boolean;
  /** Display names keyed by colour. */
  labels: Record<Color, string>;
  lastMove: readonly number[];
  /** Secondes restantes du tour, calculees par le serveur. */
  turnSecondsLeft: number;
  /** The result as the server gives it, reason included; null while playing. */
  end: CheckersEnd | null;
  /** When it ended, on the clock of this device; 0 before. */
  endedAt: number;
  /** Send a move intent. The server decides whether it happens. */
  sendMove: (move: Move) => void;
}

interface Seated {
  name: string;
  color: Color;
}

/** The first seat plays White; the server writes the colours at the start. */
function readSeats(state: CheckersRoomState): Record<string, Seated> {
  const players = state.players ? [...state.players.values()] : [];
  return Object.fromEntries(
    players
      .sort((a, b) => a.seat - b.seat)
      .map(({ userId, name, color }, index) => [
        userId,
        {
          name,
          color: (color || (index === 0 ? "white" : "black")) as Color,
        },
      ]),
  );
}

function readEnd(
  state: CheckersRoomState,
  seats: Record<string, Seated>,
): CheckersEnd | null {
  if (state.outcome !== "win" && state.outcome !== "draw") return null;
  return {
    winner:
      state.outcome === "win"
        ? (seats[state.winnerUserId ?? ""]?.color ?? "white")
        : null,
    reason: state.outcomeReason as EndReason,
  };
}

/**
 * Mirrors the authoritative room state into the shape the board and the
 * engine already understand.
 *
 * Nothing here decides anything: legality is recomputed locally only to
 * light up the squares, and the server re-validates every move it
 * receives. A client that lies simply has its message ignored.
 */
export function useOnlineCheckers(
  room: Room,
  viewerUserId: string,
): OnlineCheckers {
  const [raw, setRaw] = useState<CheckersRoomState>(
    () => room.state as unknown as CheckersRoomState,
  );
  const [lastMove, setLastMove] = useState<readonly number[]>([]);

  /** Everyone of the match: who left first is still named at the end. */
  const [seats, setSeats] = useState<Record<string, Seated>>(() =>
    readSeats(room.state as unknown as CheckersRoomState),
  );
  const [endedAt, setEndedAt] = useState(0);

  useEffect(() => {
    const sync = () => {
      const next = { ...(room.state as unknown as CheckersRoomState) };
      const now = readSeats(next);
      setRaw(next);
      setSeats((old) => (next.board ? { ...old, ...now } : now));
      if (next.outcome === "win" || next.outcome === "draw") {
        setEndedAt((old) => old || Date.now());
      }
    };
    sync();
    room.onStateChange(sync);

    room.onMessage(
      "moveApplied",
      (message: { from?: number; path?: number[] }) => {
        if (typeof message?.from !== "number" || !Array.isArray(message.path)) {
          return;
        }
        setLastMove([message.from, ...message.path]);
      },
    );
  }, [room]);

  const labels = { white: SIDES.white.name, black: SIDES.black.name };
  for (const { name, color } of Object.values(seats)) {
    if (name) labels[color] = name;
  }
  const viewerColor = seats[viewerUserId]?.color ?? null;
  const end = readEnd(raw, seats);
  const turn: Color = raw.turnColor === "black" ? "black" : "white";

  const state: GameState = {
    // Before the first state frame the board string is empty; fall back
    // to the opening position so the board renders instead of blanking.
    board: raw.board ? decodeBoard(raw.board) : createInitialBoard(),
    turn,
    idlePlies: raw.idlePlies ?? 0,
    // The engine only lights up the squares here. The end is `end`: it knows
    // reasons the engine does not (time, departure).
    outcome: { kind: "playing" },
  };

  const canPlay =
    end === null &&
    Boolean(viewerColor) &&
    raw.currentTurn === viewerUserId;

  const sendMove = useCallback(
    (move: Move) => {
      room.send("move", {
        from: move.from,
        to: move.to,
        path: [...move.path],
      });
    },
    [room],
  );

  return {
    state,
    viewerColor,
    canPlay,
    labels,
    lastMove,
    turnSecondsLeft: raw.turnSecondsLeft ?? 0,
    end,
    endedAt,
    sendMove,
  };
}

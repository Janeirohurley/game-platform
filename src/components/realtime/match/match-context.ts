"use client";

import { createContext, useContext } from "react";
import type { Room } from "@colyseus/sdk";

import type { JoinRequestStatus, LobbySnapshot } from "@/lib/realtime/types";
import type { RoomVoiceController } from "@/lib/realtime/use-livekit-voice";
import type { MatchRole } from "@/lib/realtime/use-match-room";

export type RequestStatus =
  | JoinRequestStatus
  | "idle"
  | "submitting"
  | "retrying"
  | "failed";

export type ConnectionStatus =
  | "connected"
  | "degraded"
  | "reconnecting"
  | "synchronizing"
  | "failed";

/** What `MatchScreen` knows of the table, for the frame around the game. */
export interface Match {
  room: Room;
  gameId: string;
  viewerUserId: string;
  lobby: LobbySnapshot;
  /** The price was accepted on the list: the request leaves by itself. */
  askedOnList: boolean;
  role: MatchRole;
  voice: RoomVoiceController;
  /** Arrivals, departures, new host. */
  notice: string | null;
  /** Seconds announced by the server before the start. */
  countdown: number | null;
  connection: {
    status: ConnectionStatus;
    retry: () => void;
  };
  request: {
    status: RequestStatus;
    error: string | null;
    /** Why the server refused, in its own word. */
    reason: string | null;
    /** Undefined when the server would refuse. */
    submit?: () => void;
    /** Came to play, not to watch. */
    wanted: boolean;
    cancel: () => void;
  };
  /** Leaving or closing, until the server confirms it. */
  pending: {
    kind: "leaving" | "closing";
    error: string | null;
    retry: () => void;
    giveUp: () => void;
  } | null;
  /** Leaves the table, then goes to `href` or to the open tables. */
  leave: (href?: string) => void;
  /** Closes the table for everyone (host only). */
  close: () => void;
}

export const MatchContext = createContext<Match | null>(null);

export function useMatch(): Match {
  const match = useContext(MatchContext);
  if (!match) throw new Error("useMatch must be used inside MatchScreen");
  return match;
}

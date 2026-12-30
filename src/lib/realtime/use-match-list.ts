"use client";

import { useMemo } from "react";

import { refreshLiveRooms, useLiveRooms } from "./live-rooms";
import type { RoomListing } from "./types";

export interface MatchListController {
  rooms: RoomListing[];
  loading: boolean;
  error: string | null;
  /** Force an immediate reload (also done automatically on an interval). */
  refresh: () => void;
}

const refresh = () => void refreshLiveRooms();

/** The public rooms of one game (spec section 4), out of the shared list. */
export function useMatchList(gameId: string): MatchListController {
  const { rooms, answered, failing } = useLiveRooms();
  return useMemo(
    () => ({
      rooms: rooms.filter((room) => room.metadata?.gameId === gameId),
      loading: !answered && !failing,
      error: failing ? "Liste des matchs indisponible." : null,
      refresh,
    }),
    [rooms, answered, failing, gameId],
  );
}

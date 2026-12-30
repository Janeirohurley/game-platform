"use client";

import { useMemo } from "react";

import { useLiveRooms } from "./live-rooms";
import { openTables, type OpenTable } from "./open-tables";

export type OpenTables =
  | { status: "loading" | "error"; tables: [] }
  | { status: "ready"; tables: OpenTable[] };

/** `useMatchList` for several games at once. `gameIds` must be a stable array. */
export function useOpenTables(gameIds: readonly string[]): OpenTables {
  const { rooms, answered, failing } = useLiveRooms();
  return useMemo(
    () =>
      failing || !answered
        ? { status: failing ? "error" : "loading", tables: [] }
        : {
            status: "ready",
            tables: openTables(
              gameIds.map((gameId) => ({
                gameId,
                rooms: rooms.filter((room) => room.metadata?.gameId === gameId),
              })),
            ),
          },
    [rooms, answered, failing, gameIds],
  );
}

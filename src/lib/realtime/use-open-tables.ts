"use client";

import { useEffect, useState } from "react";

import { listRooms } from "./client";
import { openTables, type OpenTable } from "./open-tables";

export type OpenTables =
  | { status: "loading" | "error"; tables: [] }
  | { status: "ready"; tables: OpenTable[] };

/**
 * `useMatchList` for several games at once. A game whose list fails is
 * skipped; `error` means that none of them answered.
 *
 * `gameIds` must be a stable array.
 */
export function useOpenTables(
  gameIds: readonly string[],
  pollMs = 5_000,
): OpenTables {
  const [state, setState] = useState<OpenTables>({
    status: "loading",
    tables: [],
  });

  useEffect(() => {
    let disposed = false;

    const load = async () => {
      if (document.hidden) return;

      const results = await Promise.allSettled(
        gameIds.map(async (gameId) => ({
          gameId,
          rooms: await listRooms(gameId),
        })),
      );
      if (disposed) return;

      const listings = results.flatMap((result) =>
        result.status === "fulfilled" ? [result.value] : [],
      );

      setState(
        listings.length === 0 && gameIds.length > 0
          ? { status: "error", tables: [] }
          : { status: "ready", tables: openTables(listings) },
      );
    };

    void load();
    const interval = window.setInterval(load, pollMs);
    document.addEventListener("visibilitychange", load);

    return () => {
      disposed = true;
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", load);
    };
  }, [gameIds, pollMs]);

  return state;
}

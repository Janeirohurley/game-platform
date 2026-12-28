import { freeSeats, rankQuickPlayCandidates } from "./quick-play";
import type { RoomListing } from "./types";

export interface OpenTable {
  gameId: string;
  roomId: string;
  seated: number;
  /** 0 once the match has started: the table can only be watched. */
  free: number;
}

/**
 * Tables worth showing, all games together: those missing the fewest
 * players first, then the matches being played. Full tables that have not
 * started and finished matches are left out: nothing to do there.
 */
export function openTables(
  listings: ReadonlyArray<{ gameId: string; rooms: readonly RoomListing[] }>,
): OpenTable[] {
  const gameOf = new Map(
    listings.flatMap(({ gameId, rooms }) =>
      rooms.map((room) => [room.roomId, gameId] as const),
    ),
  );
  // The server keeps a deserted table for a while: nobody is left there to
  // accept a player.
  const rooms = listings
    .flatMap((listing) => listing.rooms)
    .filter((room) => (room.metadata?.players ?? 0) > 0);

  return [
    ...rankQuickPlayCandidates(rooms),
    ...rooms.filter((room) => room.metadata?.phase === "playing"),
  ].map((room) => ({
    gameId: gameOf.get(room.roomId) ?? "",
    roomId: room.roomId,
    seated: room.metadata?.players ?? 0,
    free: freeSeats(room) ?? 0,
  }));
}

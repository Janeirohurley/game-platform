import "server-only";

import { cache } from "react";

import { resolveRealtimeServerUrl } from "@/lib/admin/realtime-rooms";
import { freeSeats } from "@/lib/realtime/quick-play";
import type { RoomListing } from "@/lib/realtime/types";
import { atGame, drawable } from "./preview";

/**
 * Who waits at this table. Null when nobody can sit there any more, or when
 * the game server does not answer: the link then shows the game alone.
 */
export const hostWaiting = cache(async (slug: string, roomId: string) => {
  if (!atGame(slug)) return null;
  try {
    const response = await fetch(`${resolveRealtimeServerUrl()}/api/rooms/${slug}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(2_000),
    });
    const { rooms } = (await response.json()) as { rooms: RoomListing[] };
    const room = rooms.find((table) => table.roomId === roomId);
    const name = drawable(room?.metadata?.hostName ?? "");
    return room && name && freeSeats(room) ? { name, avatar: room.metadata?.hostAvatar } : null;
  } catch {
    return null;
  }
});

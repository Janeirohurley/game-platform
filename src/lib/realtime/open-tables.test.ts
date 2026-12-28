import { expect, test } from "bun:test";

import { openTables } from "./open-tables";
import type { RoomListing } from "./types";

const room = (
  roomId: string,
  phase: string,
  players: number,
  targetPlayers: number,
): RoomListing => ({
  roomId,
  metadata: {
    gameId: "",
    gameName: "",
    phase,
    players,
    targetPlayers,
    maxPlayers: 6,
    spectators: 0,
  },
});

test("fewest missing players first, then matches to watch", () => {
  const tables = openTables([
    {
      gameId: "ludo",
      rooms: [
        room("playing", "playing", 4, 4),
        room("two-free", "waiting", 2, 4),
        room("full", "ready", 2, 2),
        room("over", "finished", 2, 2),
        room("deserted", "waiting", 0, 2),
      ],
    },
    { gameId: "chess", rooms: [room("one-free", "waiting", 1, 2)] },
  ]);

  expect(tables).toEqual([
    { gameId: "chess", roomId: "one-free", seated: 1, free: 1 },
    { gameId: "ludo", roomId: "two-free", seated: 2, free: 2 },
    { gameId: "ludo", roomId: "playing", seated: 4, free: 0 },
  ]);
});

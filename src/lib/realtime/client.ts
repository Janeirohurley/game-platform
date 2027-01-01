"use client";

import type { PaidStake } from "@/lib/games/paid";
import { Client, type Room } from "@colyseus/sdk";

import { REALTIME_TOKEN_ENDPOINT, resolveRealtimeUrl } from "./config";
import { PlainError } from "./failure";
import type { LobbySnapshot, RoomListing } from "./types";

/**
 * Connection wrapper for the Colyseus game server.
 *
 * Responsibilities kept deliberately thin:
 *   - fetch a short-lived join token from the platform,
 *   - open/join rooms with that token attached,
 *   - expose the SDK room (state sync + reconnection are the SDK's job).
 *
 * It must stay game-agnostic: Ludo-specific behaviour belongs to the
 * Ludo module.
 */

/** A server which takes longer does not answer: the player may try again. */
const WAIT_MS = 15_000;

let cachedClient: Client | null = null;
let cachedUrl: string | null = null;

export function getRealtimeClient(): Client {
  // Resolved here, in the browser, rather than at module load: the URL
  // depends on the address the page was opened from. If that address
  // changes the client is rebuilt, so a cached one never points at the
  // wrong host.
  const url = resolveRealtimeUrl();
  if (!cachedClient || cachedUrl !== url) {
    // No seat is taken by this request, so no entry either: safe to give up.
    cachedClient = new Client(url, {
      fetchFn: (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(WAIT_MS) }),
    });
    cachedUrl = url;
  }
  return cachedClient;
}

/** Ask the Next.js platform for a short-lived realtime join token. */
export async function fetchRealtimeToken(): Promise<string> {
  const response = await fetch(REALTIME_TOKEN_ENDPOINT, {
    cache: "no-store",
    signal: AbortSignal.timeout(WAIT_MS),
  });
  if (!response.ok) {
    if (response.status === 401) throw new PlainError("Connecte-toi avant de jouer en ligne.");
    if (response.status === 403) throw new PlainError("Un compte agent ne joue pas.");
    throw new Error(`The site gave no realtime token (${response.status}).`);
  }
  const payload = (await response.json()) as { token?: string };
  if (!payload.token) {
    throw new Error("The realtime token is missing.");
  }
  return payload.token;
}

/**
 * Anonymous SPECTATOR token — no platform session needed. The server
 * pins guests to watch-only: no seat, no admin, no join requests.
 */
export async function fetchGuestRealtimeToken(): Promise<string> {
  const response = await fetch(`${REALTIME_TOKEN_ENDPOINT}?scope=spectator`, {
    cache: "no-store",
    signal: AbortSignal.timeout(WAIT_MS),
  });
  if (!response.ok) {
    throw new Error(`The site gave no guest token (${response.status}).`);
  }
  const payload = (await response.json()) as { token?: string };
  if (!payload.token) {
    throw new Error("The guest token is missing.");
  }
  return payload.token;
}

/**
 * Create a room for `gameId` with the requested table size.
 *
 * `bots` asks the server to seat that many platform bots from the pool
 * (0 = none). The server clamps it to leave at least one human seat; the
 * human creator always stays, so bots never fill the whole table.
 */
export async function createRoom(
  gameId: string,
  targetPlayers: number,
  bots = 0,
  /** The entry each player pays, at a paid table. */
  entry?: PaidStake,
): Promise<Room<LobbySnapshot>> {
  const client = getRealtimeClient();
  const token = await fetchRealtimeToken();
  return orLeave(client.create(gameId, { targetPlayers, bots, token, ...(entry && { entry }) }));
}

/**
 * A new table which opens after we gave up is left at once: it closes and gives
 * the entry back. Only for a new table: leaving a match under way loses it.
 */
export function orLeave<Table extends Pick<Room, "leave">>(opening: Promise<Table>, ms = 2 * WAIT_MS): Promise<Table> {
  return new Promise((resolve, reject) => {
    let late = false;
    const timer = setTimeout(() => {
      late = true;
      reject(new Error("The table took too long to open."));
    }, ms);
    opening
      .then((room) => (late ? void room.leave() : resolve(room)), reject)
      .finally(() => clearTimeout(timer));
  });
}

/**
 * Join an existing room by id.
 *
 * `mode: "play"` sends a player request the room admin must approve
 * (except for the room creator, recognised server-side). `mode:
 * "watch"` lands as a spectator immediately, no approval, no seat.
 * Omitting the mode keeps the legacy default ("play") so existing call
 * sites keep working while the flows migrate.
 */
export async function joinRoom(
  gameId: string,
  roomId: string,
  mode: "play" | "watch" = "play",
): Promise<Room<LobbySnapshot>> {
  const client = getRealtimeClient();
  const token = await fetchRealtimeToken();
  return client.joinById(roomId, { token, mode });
}

/**
 * Watch a room. Spectating needs no account: a signed-in viewer watches
 * as themselves (and may later ask to play), an anonymous one is handed
 * a guest token that the server pins to watch-only — no seat, no admin,
 * no join request, ever.
 */
export async function watchRoom(roomId: string): Promise<Room<LobbySnapshot>> {
  const client = getRealtimeClient();
  let token: string | null = null;
  try {
    token = await fetchRealtimeToken();
  } catch {
    token = null; // not signed in — fall through to the guest token
  }
  if (!token) {
    token = await fetchGuestRealtimeToken();
  }
  return client.joinById(roomId, { token, mode: "watch" });
}

/**
 * The server no longer knows this table (Colyseus MATCHMAKE_INVALID_ROOM_ID):
 * everyone left, or it restarted mid-match. Trying again cannot help, it
 * brings its saved tables back before it answers anyone.
 */
export const isTableGone = (error: unknown): boolean =>
  (error as { code?: number } | null)?.code === 522;

/** Reconnect with a seat-reservation token after a refresh or a blip. */
export async function reconnectRoom(
  reconnectionToken: string,
): Promise<Room<LobbySnapshot>> {
  const client = getRealtimeClient();
  return client.reconnect(reconnectionToken) as Promise<Room<LobbySnapshot>>;
}

/**
 * The public tables of every game, and the hour of the server.
 *
 * Read from the matchmaker by the realtime server: rooms publish their
 * players, spectators and phase as they live, absent ones no longer exist.
 */
export async function listAllRooms(): Promise<{ now: number; rooms: RoomListing[]; closedGames: string[]; closedVariants: string[] }> {
  const { data } = await getRealtimeClient().http.get("/api/rooms");
  const { now, rooms, closedGames = [], closedVariants = [] } = data as {
    now?: number;
    rooms?: RoomListing[];
    closedGames?: string[];
    closedVariants?: string[];
  };
  // Anything else than the list is a failure, not « nobody plays ».
  if (!Array.isArray(rooms)) throw new Error("The list of tables is unreadable.");
  return { now: now ?? Date.now(), rooms, closedGames, closedVariants };
}

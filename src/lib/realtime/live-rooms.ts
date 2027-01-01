"use client";

import { useSyncExternalStore } from "react";

import { listAllRooms } from "./client";
import type { RoomListing } from "./types";

/**
 * Every table of every game, asked once for the whole page: the menu, the
 * library, « En ce moment », « Parties » and the list of each game read this.
 */
export interface LiveRooms {
  rooms: readonly RoomListing[];
  /** The server answered at least once: an empty list means nobody plays. */
  answered: boolean;
  /** The last try failed; the rooms are those of the last answer. */
  failing: boolean;
  /** Clock of the server minus the clock of this device, in milliseconds. */
  offset: number;
  /** Hidden by an administrator: no page offers them. */
  closedGames: readonly string[];
  /** The same for one way of playing: `variant:ludo:classic`. */
  closedVariants: readonly string[];
}

const EVERY_MS = 5_000;
const TIMEOUT_MS = 8_000;
const NOTHING: LiveRooms = { rooms: [], answered: false, failing: false, offset: 0, closedGames: [], closedVariants: [] };

let state = NOTHING;
let timer: ReturnType<typeof setInterval> | undefined;
let asking: Promise<void> | undefined;
const listeners = new Set<() => void>();

const set = (next: LiveRooms) => {
  state = next;
  listeners.forEach((listener) => listener());
};

export function refreshLiveRooms(): Promise<void> {
  asking ??= Promise.race([
    listAllRooms(),
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error("no answer")), TIMEOUT_MS),
    ),
  ])
    .then(({ now, rooms, closedGames, closedVariants }) =>
      set({ rooms, closedGames, closedVariants, answered: true, failing: false, offset: now - Date.now() }),
    )
    .catch(() => set({ ...state, failing: true }))
    .finally(() => (asking = undefined));
  return asking;
}

const poll = () => {
  if (!document.hidden) void refreshLiveRooms();
};

function subscribe(listener: () => void) {
  if (listeners.size === 0) {
    poll();
    timer = setInterval(poll, EVERY_MS);
    document.addEventListener("visibilitychange", poll);
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size > 0) return;
    clearInterval(timer);
    document.removeEventListener("visibilitychange", poll);
  };
}

export const useLiveRooms = (): LiveRooms =>
  useSyncExternalStore(
    subscribe,
    () => state,
    () => NOTHING,
  );

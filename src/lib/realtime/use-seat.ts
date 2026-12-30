"use client";

import { useEffect, useSyncExternalStore } from "react";

/** The table where the signed-in player still has a seat. */
export interface Seat {
  gameId: string;
  roomId: string;
  hostName: string;
  players: number;
  /** Paid match, connection lost: when the seat is given up, on this clock. */
  until: number | null;
}

const EVERY_MS = 10_000;
/** The game server keeps its answer for two seconds. */
const FORGET_MS = 5_000;

let seat: Seat | null = null;
let left = { roomId: "", at: 0 };
const listeners = new Set<() => void>();

const set = (next: Seat | null) => {
  seat = next;
  listeners.forEach((listener) => listener());
};

/** Just left on purpose: the line must not come back for a moment. */
export function forgetSeat(roomId: string): void {
  left = { roomId, at: Date.now() };
  if (seat?.roomId === roomId) set(null);
}

async function ask(): Promise<void> {
  if (document.hidden) return;
  try {
    const response = await fetch("/api/realtime/seat", { cache: "no-store" });
    if (!response.ok) return;
    const found = ((await response.json()) as {
      seat: (Omit<Seat, "until"> & { leftMs: number | null }) | null;
    }).seat;
    const gone = found?.roomId === left.roomId && Date.now() - left.at < FORGET_MS;
    set(
      found && !gone
        ? { ...found, until: found.leftMs === null ? null : Date.now() + found.leftMs }
        : null,
    );
  } catch {
    // No answer: the line stays as it was.
  }
}

/** Asks nothing for a visitor. */
export function useSeat(signedIn: boolean): Seat | null {
  useEffect(() => {
    if (!signedIn) return;
    void ask();
    const timer = setInterval(ask, EVERY_MS);
    document.addEventListener("visibilitychange", ask);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", ask);
    };
  }, [signedIn]);
  const known = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => seat,
    () => null,
  );
  return signedIn ? known : null;
}

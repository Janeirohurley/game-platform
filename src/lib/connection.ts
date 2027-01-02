"use client";

import { useSyncExternalStore } from "react";

/**
 * Does the site answer? The browser only knows whether the device has a network:
 * a Wi-Fi without Internet, or a server that restarts, looks fine to it.
 *
 * `offline`: no network. `away`: a network, no answer. `server`: the way is open, the site is down.
 */
export type Connection = "ok" | "offline" | "away" | "server";

const TIMEOUT_MS = 6_000;
/** Ten requests that fail together ask once. */
const PAUSE_MS = 4_000;
const FIRST_RETRY_MS = 5_000;
const MAX_RETRY_MS = 60_000;

let state: Connection = "ok";
let asking: Promise<Connection> | undefined;
let askedAt = -Infinity;
let failures = 0;
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

async function ask(): Promise<Connection> {
  try {
    const { ok, status } = await fetch("/api/health", {
      cache: "no-store",
      // The sign-in page of a public Wi-Fi is not the site.
      redirect: "error",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return ok ? "ok" : status >= 500 ? "server" : "away";
  } catch {
    return navigator.onLine ? "away" : "offline";
  }
}

/** One question at a time, however many ask. */
export function checkConnection(): Promise<Connection> {
  asking ??= ask().then((next) => {
    asking = undefined;
    askedAt = performance.now();
    clearTimeout(timer);
    failures = next === "ok" ? 0 : failures + 1;
    if (next !== "ok") timer = setTimeout(again, Math.min(FIRST_RETRY_MS * 2 ** (failures - 1), MAX_RETRY_MS));
    if (next !== state) {
      state = next;
      listeners.forEach((listener) => listener());
    }
    return next;
  });
  return asking;
}

/** A hidden page asks nothing: it does when it is looked at again. */
function again() {
  if (!document.hidden && state !== "ok") void checkConnection();
}

/** A request had no answer: is it the site, or this request only? */
export function doubtConnection() {
  if (performance.now() - askedAt > PAUSE_MS) void checkConnection();
}

if (typeof window !== "undefined") {
  window.addEventListener("offline", () => void checkConnection());
  window.addEventListener("online", () => void checkConnection());
  document.addEventListener("visibilitychange", again);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export const useConnection = (): Connection =>
  useSyncExternalStore(
    subscribe,
    () => state,
    () => "ok",
  );

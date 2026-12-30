"use client";

import { useSyncExternalStore } from "react";

/** Browser memory, the same for every component that reads it. */

/** What « Prépare ta partie » remembers of a game. */
export const setupKey = (slug: string) => `arena:${slug}:setup`;

/** Used alone when the browser refuses storage. */
const memory = new Map<string, string>();
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export function readText(key: string): string | null {
  const text = memory.get(key);
  if (text !== undefined) return text;
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeText(key: string, text: string) {
  memory.set(key, text);
  try {
    localStorage.setItem(key, text);
  } catch {
    // `memory` keeps it until the page is left.
  }
  listeners.forEach((listener) => listener());
}

export function useStoredText(key: string): string | null {
  return useSyncExternalStore(
    subscribe,
    () => readText(key),
    () => null,
  );
}

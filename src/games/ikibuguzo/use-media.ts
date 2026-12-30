"use client";

import { useCallback, useSyncExternalStore } from "react";

/** Follows a media query. */
export function useMedia(text: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const query = window.matchMedia(text);
      query.addEventListener("change", onChange);
      return () => query.removeEventListener("change", onChange);
    },
    [text],
  );
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(text).matches,
    () => false,
  );
}

export const REDUCED = "(prefers-reduced-motion: reduce)";

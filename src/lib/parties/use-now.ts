"use client";

import { useSyncExternalStore } from "react";

const subscribe = (listener: () => void) => {
  const timer = setInterval(listener, 1_000);
  return () => clearInterval(timer);
};

/** The hour of the server, moving by `step` milliseconds; 0 while the page is drawn by the site. */
export const useServerNow = (offset: number, step = 1_000) =>
  useSyncExternalStore(
    subscribe,
    () => Math.floor((Date.now() + offset) / step) * step,
    () => 0,
  );

"use client";

import { useSyncExternalStore } from "react";

/** A computer: wide, and higher than a phone lying down. The same in the styles. */
const DESK = "(min-width: 1024px) and (min-height: 521px)";

export const isDesk = () => window.matchMedia(DESK).matches;

export const useDesk = () =>
  useSyncExternalStore(
    (onChange) => {
      const query = window.matchMedia(DESK);
      query.addEventListener("change", onChange);
      return () => query.removeEventListener("change", onChange);
    },
    isDesk,
    () => false,
  );

"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

import { ChessMatch } from "./chess-match";

/** One match for the life of the page, stopped when it is left. */
export function useChessMatch() {
  const [match] = useState(() => new ChessMatch());
  useEffect(() => () => match.stop(), [match]);
  return { match, view: useSyncExternalStore(match.subscribe, match.view, match.view) };
}

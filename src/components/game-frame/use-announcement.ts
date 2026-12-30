"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const LIFETIME_MS = 4_000;

/** The last thing that happened, shown for a moment in the announcement zone. */
export function useAnnouncement(): [string | null, (text: string) => void] {
  const [text, setText] = useState<string | null>(null);
  const timer = useRef(0);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const say = useCallback((next: string) => {
    setText(next);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setText(null), LIFETIME_MS);
  }, []);

  return [text, say];
}

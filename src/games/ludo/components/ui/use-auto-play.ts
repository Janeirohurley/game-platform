"use client";

import { useEffect, useRef, useState } from "react";

export const AUTO_PLAY_SECONDS = 30;

/**
 * Plays for a player who does nothing for 30 seconds. Returns the seconds
 * left, or null while it is off. The time spent with `running` false (hidden
 * tab, pause) does not count.
 */
export function useAutoPlay({
  startTime,
  enabled,
  running,
  onAutoPlay,
}: {
  startTime: number | null;
  enabled: boolean;
  running: boolean;
  onAutoPlay: () => void;
}): number | null {
  const [count, setCount] = useState({ startTime, left: AUTO_PLAY_SECONDS });
  const stoppedAt = useRef<number | null>(null);
  const stoppedMs = useRef(0);

  const play = useRef(onAutoPlay);
  useEffect(() => {
    play.current = onAutoPlay;
  });

  // A new turn starts a new count.
  useEffect(() => {
    stoppedMs.current = 0;
    if (stoppedAt.current !== null) stoppedAt.current = Date.now();
  }, [startTime]);

  useEffect(() => {
    if (!running) {
      stoppedAt.current ??= Date.now();
      return;
    }
    if (stoppedAt.current !== null) {
      stoppedMs.current += Date.now() - stoppedAt.current;
      stoppedAt.current = null;
    }
    if (!enabled || startTime === null) return;

    const tick = () => {
      const elapsed = Date.now() - stoppedMs.current - startTime;
      const left = Math.max(0, AUTO_PLAY_SECONDS - Math.floor(elapsed / 1000));
      setCount({ startTime, left });
      if (left === 0) {
        window.clearInterval(timer);
        play.current();
      }
    };
    const timer = window.setInterval(tick, 500);
    return () => window.clearInterval(timer);
  }, [startTime, enabled, running]);

  if (!enabled || startTime === null) return null;
  return count.startTime === startTime ? count.left : AUTO_PLAY_SECONDS;
}

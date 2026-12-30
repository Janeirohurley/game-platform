"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { useDocumentVisible } from "@/hooks/use-document-visible";
import { clearGameState, loadGameState, saveGameState } from "@/lib/games/persistence";

import { Effects } from "../effects";
import { FIXED_STEP_SECONDS, TABLE } from "../engine/constants";
import { RallyMatch } from "../engine/rally-match";
import type { Difficulty, RallyEvent, RallySave, RallySnapshot } from "../engine/types";

/** Never simulate more than this in one frame after a stall. */
const MAX_CATCH_UP_SECONDS = 0.25;

/** Clé + version de la sauvegarde (reprise après rafraîchissement). */
const SAVE_KEY = "arena:rally:local";
const SAVE_VERSION = 1;

interface RallyLoop {
  match: RallyMatch;
  /** What is drawn around the ball. */
  effects: Effects;
  /** The last ball has been watched: the end may be shown. */
  settled: boolean;
  /** Mirrored a few times a second — enough for the scoreboard. */
  hud: RallySnapshot;
  lastPoint: { reason: string; side: 0 | 1 } | null;
  start: (level: Difficulty) => void;
  serve: () => void;
  togglePause: () => void;
  mustServe: () => boolean;
  /** Steer the paddle to a place across the table, or by a step. */
  aim: (x: number) => void;
  nudge: (dx: number) => void;
  setPower: (down: boolean) => void;
}

/**
 * Drives the match on a fixed 120 Hz step, decoupled from the display
 * refresh, so physics behave the same on a 60 Hz laptop and a 144 Hz
 * monitor. Rendering reads the engine directly; only the scoreboard
 * goes through React state.
 *
 * The match is mirrored to `localStorage` while it is live and restored on
 * reload, so a refresh does not throw away a game in progress; the tab is
 * also frozen while hidden (the page is not being watched — same rule as
 * Tetris). A manual pause always wins over the automatic one.
 */
export function useRallyLoop(prepared: Difficulty | null): RallyLoop {
  const [lastPoint, setLastPoint] = useState<RallyLoop["lastPoint"]>(null);
  const [settled, setSettled] = useState(true);
  const [effects] = useState(() => new Effects());

  // The match is a mutable object created once. A lazy useState holds it
  // for the life of the component and, unlike a ref, is safe to read
  // while rendering. On the very first call we rehydrate a saved match
  // (unless it was finished or never started), or start the one that was
  // just prepared.
  const [match] = useState(() => {
    let booting = true;
    const options = {
      level: prepared ?? "club",
      onEvent: (event: RallyEvent) => {
        // Starting here emits events while React renders: nothing to show yet.
        if (booting) return;
        if (event.type === "hit") effects.hit(event.side === 0, event.side, event.powered);
        if (event.type === "net") effects.net();
        if (event.type === "bounce") effects.bounce({ ...event, y: TABLE.top });
        if (event.type === "point") {
          setLastPoint({ reason: event.reason, side: event.side });
          setSettled(false);
          // The engine has just kept a quarter of the speed.
          const { ball } = booted;
          effects.point(
            { ...ball, vx: ball.vx * 4, vz: ball.vz * 4 },
            event.side,
            event.reason,
            1,
            event.matchOver,
          );
        }
        if (event.type === "serve" || event.type === "start") {
          setLastPoint(null);
          effects.serve(event.type === "serve" ? event.side : undefined);
        }
      },
    };

    const saved = prepared
      ? null
      : loadGameState<RallySave>(SAVE_KEY, SAVE_VERSION);
    const booted =
      saved && saved.state !== "over" && saved.state !== "intro"
        ? RallyMatch.restore(saved, options)
        : new RallyMatch(options);
    if (prepared) booted.start(prepared);
    booting = false;
    return booted;
  });

  const [hud, setHud] = useState<RallySnapshot>(() => match.snapshot());

  // Fixed-step loop with an accumulator.
  useEffect(() => {
    let frame = 0;
    let previous = performance.now();
    let accumulator = 0;
    let sinceHud = 0;

    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);

      const elapsed = Math.min((now - previous) / 1000, MAX_CATCH_UP_SECONDS);
      previous = now;
      accumulator += elapsed;

      while (accumulator >= FIXED_STEP_SECONDS) {
        match.step(FIXED_STEP_SECONDS);
        effects.step(FIXED_STEP_SECONDS, match.state, match.ball);
        accumulator -= FIXED_STEP_SECONDS;
      }

      // The scoreboard does not need 120 updates a second.
      sinceHud += elapsed;
      if (sinceHud >= 0.1) {
        sinceHud = 0;
        setHud(match.snapshot());
        setSettled(effects.settled());
      }
    };

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [match, effects]);

  // Freeze the match when the tab is hidden, and resume it on return — unless
  // the player paused by hand, which always takes precedence. The engine is
  // driven directly (no setState here) so this stays a plain side effect.
  const visible = useDocumentVisible();
  const autoPaused = useRef(false);
  useEffect(() => {
    if (!visible) {
      if (
        match.state === "playing" ||
        match.state === "ready" ||
        match.state === "point"
      ) {
        match.togglePause();
        autoPaused.current = true;
      }
      return;
    }
    if (autoPaused.current) {
      autoPaused.current = false;
      if (match.state === "paused") match.togglePause();
    }
  }, [visible, match]);

  // Mirror the live match; a finished or unstarted one leaves nothing to
  // resume, so the save is cleared.
  useEffect(() => {
    if (hud.state === "over" || hud.state === "intro") {
      clearGameState(SAVE_KEY);
      return;
    }
    saveGameState<RallySave>(SAVE_KEY, SAVE_VERSION, match.serialize());
  }, [match, hud]);

  const start = useCallback(
    (next: Difficulty) => {
      match.start(next);
      setHud(match.snapshot());
    },
    [match],
  );

  const serve = useCallback(() => {
    match.playerServe();
  }, [match]);

  const togglePause = useCallback(() => {
    match.togglePause();
    setHud(match.snapshot());
  }, [match]);

  const mustServe = useCallback(
    () => match.state === "ready" && match.server === 0,
    [match],
  );

  const aim = useCallback((x: number) => match.setTarget(x), [match]);
  const nudge = useCallback((dx: number) => match.nudgeTarget(dx), [match]);

  const setPower = useCallback(
    (down: boolean) => {
      match.setPower(down);
    },
    [match],
  );

  return {
    match,
    effects,
    settled,
    hud,
    lastPoint,
    start,
    serve,
    togglePause,
    mustServe,
    aim,
    nudge,
    setPower,
  };
}

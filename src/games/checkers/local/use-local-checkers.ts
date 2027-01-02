"use client";

import { useCallback, useEffect, useState } from "react";

import { useLocalLaunch } from "@/lib/games/launch";
import type { Launch } from "@/lib/games/setup";
import { loadGameState, saveGameState, clearGameState } from "@/lib/games/persistence";

import { chooseMove, levelOf, type CheckersLevel } from "../engine/brain";
import { applyMove, createInitialState } from "../engine/rules";
import type { Color, GameState, Move } from "../engine/types";

/** The side the computer plays, and how well. */
interface Computer {
  side: Color;
  level: CheckersLevel;
}

interface LocalCheckers {
  /** Null when two people share the device. */
  computer: Computer | null;
  state: GameState;
  /** Squares touched by the previous move, for the board's trail. */
  lastMove: readonly number[];
  /** Number of plies played, shown in the status panel. */
  plies: number;
  /** Time played, frozen at the end. */
  durationMs: number;
  play: (move: Move) => void;
  reset: () => void;
}

/** Clé + version de la sauvegarde (reprise après rafraîchissement). */
const SAVE_KEY = "arena:checkers:local";
const SAVE_VERSION = 1;

interface CheckersSave {
  state: GameState;
  lastMove: readonly number[];
  plies: number;
  /** Time played so far; absent from the older saves. */
  playedMs?: number;
  computer?: Computer | null;
}

/** The time a person takes to choose: never twice the same. */
const thinkingMs = () => 900 + Math.random() * 1_000;

/**
 * Reconstruit l'état initial à partir de la sauvegarde, ou part d'une partie
 * neuve. La partie n'est reprise que si elle était encore en cours ; un plateau
 * déjà terminé est ignoré (on rouvre une nouvelle partie, contre le même
 * adversaire).
 */
function bootCheckers(launch: Launch | null): CheckersSave {
  const saved = launch
    ? null
    : loadGameState<CheckersSave>(SAVE_KEY, SAVE_VERSION);
  if (saved?.state && saved.state.outcome.kind === "playing") return saved;
  const computer: Computer | null =
    launch?.way === "solo"
      ? {
          side: launch.options.color === 1 ? "white" : "black",
          level: levelOf(launch.options.level),
        }
      : (saved?.computer ?? null);
  return { state: createInitialState(), lastMove: [], plies: 0, computer };
}

/**
 * Local game: two players share one device, or one plays the computer.
 *
 * No server, no network — just the engine. The hook holds the state and
 * nothing else; every rule is the engine's, which is why the online mode
 * can be refereed by the identical logic server-side. The position is
 * mirrored to `localStorage` so a reload resumes the same game.
 */
export function useLocalCheckers(): LocalCheckers {
  const launch = useLocalLaunch("checkers");
  const [boot] = useState(() => bootCheckers(launch));
  const computer = boot.computer ?? null;
  const [state, setState] = useState<GameState>(boot.state);
  const [lastMove, setLastMove] = useState<readonly number[]>(boot.lastMove);
  const [plies, setPlies] = useState(boot.plies);

  // A game taken up again goes on from the time already played.
  const [startedAt, setStartedAt] = useState(
    () => Date.now() - (boot.playedMs ?? 0),
  );
  const [playedMs, setPlayedMs] = useState(boot.playedMs ?? 0);

  const play = useCallback((move: Move) => {
    setState((current) => applyMove(current, move));
    setLastMove([move.from, ...move.path]);
    setPlies((count) => count + 1);
    setPlayedMs(Date.now() - startedAt);
  }, [startedAt]);

  const reset = useCallback(() => {
    setState(createInitialState());
    setLastMove([]);
    setPlies(0);
    setStartedAt(Date.now());
    setPlayedMs(0);
  }, []);

  // Sauvegarde à chaque coup ; à deux, un plateau terminé ou intact est effacé,
  // pour repartir sur une partie neuve au prochain chargement. Contre
  // l'ordinateur il reste : il dit qui est l'adversaire.
  useEffect(() => {
    if (!computer && (state.outcome.kind !== "playing" || plies === 0)) {
      clearGameState(SAVE_KEY);
      return;
    }
    saveGameState<CheckersSave>(SAVE_KEY, SAVE_VERSION, { state, lastMove, plies, playedMs, computer });
  }, [state, lastMove, plies, playedMs, computer]);

  return { computer, state, lastMove, plies, play, reset, durationMs: playedMs };
}

/** The computer plays its turn, once `ready`: nothing moves, no pause. */
export function useComputerTurn(
  { computer, state, play }: LocalCheckers,
  ready: boolean,
): void {
  const thinks =
    ready &&
    computer !== null &&
    state.outcome.kind === "playing" &&
    state.turn === computer.side;

  useEffect(() => {
    if (!thinks) return;
    const timer = window.setTimeout(() => {
      const move = chooseMove(state, computer.level);
      if (move) play(move);
    }, thinkingMs());
    return () => window.clearTimeout(timer);
  }, [thinks, computer, state, play]);
}

"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { BackToSetup } from "@/components/back-to-setup";
import { isPageKey } from "@/components/game-frame/keys";
import { LocalFrame } from "@/components/game-frame/local-frame";
import { RulesIcon } from "@/components/game-frame/wooden-frame";
import { whole } from "@/lib/games/paid";
import { useSoundMute } from "@/lib/use-sound-mute";

import { EndText, HowToPlay, PauseCard, RestartCard } from "../components/cards";
import type {
  ConsoleKey,
  ConsolePhase,
  ConsolePressed,
} from "../components/console/console-keys";
import { TetrisConsole } from "../components/console/tetris-console";
import { CONFETTI, useLeftHand } from "../components/screen";
import { TetrisFrame } from "../components/tetris-frame";
import type { TetrisInput } from "../engine";
import { useTetrisLoop } from "./use-tetris-loop";
import { useTetrisSound } from "./use-tetris-sound";

const KEYBOARD_TO_CONSOLE: Record<string, ConsoleKey> = {
  ArrowLeft: "left",
  ArrowRight: "right",
  ArrowUp: "rotate",
  ArrowDown: "down",
  " ": "drop",
  p: "pause",
  P: "pause",
  r: "reset",
  R: "reset",
  s: "music",
  S: "music",
};

/** Touches qui se répètent quand on les maintient : [délai initial, intervalle] en ms. */
const REPEAT: Partial<Record<ConsoleKey, readonly [number, number]>> = {
  left: [200, 100],
  right: [200, 100],
  // Descente douce très réactive, comme l'original (down.js : 40 ms / 40 ms).
  down: [40, 40],
};

const DROP_RECOIL_MS = 100;
const END_WAIT_MS = 1_500;

/**
 * Partie locale de Tetris sur la console. Ce composant est le seul à relier
 * trois mondes : le clavier et les boutons de la console (entrées), le
 * moteur pur (règles) et le son. Aucune progression (XP, Elo) n'est écrite :
 * sans serveur, aucun résultat n'est digne de confiance — même règle que le
 * Ludo local.
 */
export function TetrisSession() {
  const { game, paused, best, started, send, restart, togglePause } =
    useTetrisLoop();
  const { muted, setMuted } = useSoundMute();
  const soundOn = !muted;
  const [pressed, setPressed] = useState<ConsolePressed>({});
  const [dropped, setDropped] = useState(false);
  const play = useTetrisSound(soundOn);
  const { leftHanded } = useLeftHand();
  const [question, setQuestion] = useState<"rules" | "restart" | null>(null);

  // Timers de répétition (maintien d'une touche) et de recul de la console.
  const repeatTimers = useRef<Partial<Record<ConsoleKey, number>>>({});
  const recoilTimer = useRef<number>(0);

  const stopRepeat = useCallback((key: ConsoleKey) => {
    const id = repeatTimers.current[key];
    if (id !== undefined) {
      window.clearTimeout(id);
      window.clearInterval(id);
      delete repeatTimers.current[key];
    }
  }, []);

  const releaseAll = useCallback(() => {
    (Object.keys(repeatTimers.current) as ConsoleKey[]).forEach(stopRepeat);
    setPressed({});
  }, [stopRepeat]);

  /** Une fenêtre s'ouvre sous le doigt : aucune flèche ne reste appuyée. */
  const switchPause = useCallback(() => {
    releaseAll();
    togglePause();
  }, [releaseAll, togglePause]);
  const hold = useCallback(
    (next: boolean) => {
      if (next !== paused) switchPause();
    },
    [paused, switchPause],
  );
  /** La partie attend pendant qu'on lit. */
  const ask = useCallback(
    (next: "rules" | "restart") => {
      hold(true);
      setQuestion(next);
    },
    [hold],
  );
  const resume = useCallback(() => {
    setQuestion(null);
    hold(false);
  }, [hold]);
  const begin = useCallback(() => {
    setQuestion(null);
    restart();
    play("start");
  }, [restart, play]);

  const act = useCallback(
    (key: ConsoleKey) => {
      const inputByKey: Partial<Record<ConsoleKey, TetrisInput>> = {
        left: "left",
        right: "right",
        rotate: "rotate",
        down: "softDrop",
        drop: "hardDrop",
      };
      const input = inputByKey[key];

      if (input) {
        send(input);
        if (key === "rotate") play("rotate");
        else if (key === "drop") play("fall");
        else play("move");

        if (key === "drop") {
          setDropped(true);
          window.clearTimeout(recoilTimer.current);
          recoilTimer.current = window.setTimeout(() => setDropped(false), DROP_RECOIL_MS);
        }
        return;
      }

      if (key === "pause") {
        setQuestion(null);
        switchPause();
      }
      if (key === "music") setMuted(soundOn);
      if (key === "reset") {
        // Tout près de Pause : on demande, sauf quand il n'y a rien à perdre.
        if (game.status === "over") begin();
        else ask("restart");
      }
    },
    [send, play, switchPause, setMuted, soundOn, game.status, begin, ask],
  );

  const handleKey = useCallback(
    (key: ConsoleKey, phase: ConsolePhase) => {
      if (phase === "down") {
        // Un appui déjà en cours (répétition clavier du système) est ignoré :
        // c'est notre propre minuterie qui gère le maintien.
        if (repeatTimers.current[key] !== undefined) return;
        setPressed((current) => ({ ...current, [key]: true }));
        act(key);

        const repeat = REPEAT[key];
        if (repeat) {
          const [begin, interval] = repeat;
          repeatTimers.current[key] = window.setTimeout(() => {
            repeatTimers.current[key] = window.setInterval(() => act(key), interval);
          }, begin);
        }
        return;
      }

      stopRepeat(key);
      // `pause` et `music` restent allumés selon leur état, pas selon l'appui.
      setPressed((current) => ({ ...current, [key]: false }));
    },
    [act, stopRepeat],
  );

  // Clavier physique : mêmes entrées que les boutons de la console.
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const key = KEYBOARD_TO_CONSOLE[event.key];
      if (!key || event.metaKey || event.ctrlKey || event.altKey) return;
      if (isPageKey(event)) return;
      // Évite que les flèches et l'espace fassent défiler la page.
      event.preventDefault();
      if (!started || event.repeat) return;
      handleKey(key, "down");
    }

    function onKeyUp(event: KeyboardEvent) {
      const key = KEYBOARD_TO_CONSOLE[event.key];
      if (key) handleKey(key, "up");
    }

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    // Fenêtre perdue de vue : on relâche tout, sinon une touche « reste enfoncée ».
    window.addEventListener("blur", releaseAll);
    document.addEventListener("visibilitychange", releaseAll);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", releaseAll);
      document.removeEventListener("visibilitychange", releaseAll);
      releaseAll();
      window.clearTimeout(recoilTimer.current);
    };
  }, [handleKey, releaseAll, started]);

  // Sons déclenchés par le RÉSULTAT d'un coup : on compare à l'état précédent.
  const previous = useRef({ lines: game.lines, status: game.status });
  useEffect(() => {
    if (game.lines > previous.current.lines) play("clear");
    if (game.status === "over" && previous.current.status !== "over") play("gameover");
    previous.current = { lines: game.lines, status: game.status };
  }, [game.lines, game.status, play]);

  // L'écran se remplit d'abord : la fenêtre de fin attend.
  const over = game.status === "over";
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    if (!over) return;
    const id = window.setTimeout(() => setSettled(true), END_WAIT_MS);
    return () => {
      window.clearTimeout(id);
      setSettled(false);
    };
  }, [over]);

  if (!started) return <BackToSetup slug="tetris" />;

  const record = Math.max(best, game.score);

  return (
    <LocalFrame
      frame={TetrisFrame}
      slug="tetris"
      // La pause est une fenêtre du jeu, plus bas.
      paused={false}
      onPause={hold}
      onRestart={begin}
      keepsGame
      pauseCard={{}}
      end={
        over && settled
          ? {
              title: game.score > best ? "Nouveau record !" : "Partie terminée",
              text: <EndText score={game.score} lines={game.lines} best={record} />,
              mood: game.score > best ? { result: "won", colors: CONFETTI } : undefined,
            }
          : null
      }
      card={
        over ? null : question === "rules" ? (
          <HowToPlay onClose={resume} />
        ) : question === "restart" ? (
          <RestartCard onStay={resume} onRestart={begin} />
        ) : (
          paused && (
            <PauseCard
              onResume={resume}
              onRestart={() => act("reset")}
            />
          )
        )
      }
      players={[
        {
          id: "you",
          name: "Toi",
          info: record > 0 ? `Record : ${whole(record)}` : "Pas encore de record",
          color: "#4d59ee",
          near: true,
        },
      ]}
      actions={[
        { label: "Comment jouer", icon: RulesIcon, onClick: () => ask("rules") },
      ]}
    >
      <TetrisConsole
        game={game}
        pressed={{ ...pressed, music: soundOn, pause: paused }}
        dropped={dropped}
        onKey={handleKey}
        leftHanded={leftHanded}
        solo={{ best, soundOn, paused }}
      />
    </LocalFrame>
  );
}

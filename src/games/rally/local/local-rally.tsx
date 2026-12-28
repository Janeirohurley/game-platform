"use client";

import { useCallback, useEffect, useRef } from "react";
import { Canvas } from "@react-three/fiber";

import { BackToSetup } from "@/components/back-to-setup";
import { FrameCamera } from "@/components/game-frame/frame-camera";
import {
  Announcement,
  BigButton,
  TurnMessage,
} from "@/components/game-frame/game-frame";
import { isPageKey } from "@/components/game-frame/keys";
import { LocalFrame } from "@/components/game-frame/local-frame";
import { useLocalLaunch } from "@/lib/games/launch";

import {
  RALLY_CAMERA,
  RALLY_FRAMING,
  RALLY_RENDERER,
  RallyScene,
} from "../components/rally-scene";
import { POINT_REASONS, RALLY_COLORS } from "../labels";
import type { Difficulty } from "../engine/types";
import { useRallyLoop } from "./use-rally-loop";

const LEVELS: Record<Difficulty, string> = {
  chill: "Tranquille",
  club: "Club",
  pro: "Pro",
};

/**
 * Rally, single screen against the computer. Pointer, A/D and touch all steer
 * the same paddle; holding any of them plays a power shot.
 */
export function LocalRally() {
  const launch = useLocalLaunch("rally");
  const {
    match,
    hud,
    lastPoint,
    start,
    serve,
    togglePause,
    aimAtRatio,
    nudge,
    setPower,
  } = useRallyLoop((launch?.options.level as Difficulty | undefined) ?? null);

  const court = useRef<HTMLDivElement>(null);
  const held = useRef(new Set<string>());

  // Pointer: the paddle follows the cursor across the court's width.
  const handlePointer = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      const box = court.current?.getBoundingClientRect();
      if (!box || box.width === 0) return;
      aimAtRatio((event.clientX - box.left) / box.width);
    },
    [aimAtRatio],
  );

  const handlePointerDown = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (event.button > 0) return;
      handlePointer(event);
      setPower(true);
      serve();
    },
    [handlePointer, serve, setPower],
  );

  // Keyboard: A/D steer, space serves, P and Escape pause.
  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      if (isPageKey(event)) return;
      const key = event.key.toLowerCase();
      if (key === " " || key === "spacebar") {
        event.preventDefault();
        serve();
        setPower(true);
        return;
      }
      if (key === "p" || key === "escape") {
        togglePause();
        return;
      }
      if (key === "a" || key === "d" || key === "arrowleft" || key === "arrowright") {
        held.current.add(key);
      }
    };

    const up = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      held.current.delete(key);
      if (key === " " || key === "spacebar") setPower(false);
    };

    const release = () => {
      held.current.clear();
      setPower(false);
    };

    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", release);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", release);
    };
  }, [serve, togglePause, setPower]);

  // Held arrow/A/D keys nudge the paddle every frame.
  useEffect(() => {
    let frame = 0;
    const step = () => {
      frame = requestAnimationFrame(step);
      const keys = held.current;
      if (keys.has("a") || keys.has("arrowleft")) nudge(-1);
      if (keys.has("d") || keys.has("arrowright")) nudge(1);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [nudge]);

  const over = hud.state === "over";
  const paused = hud.state === "paused";
  const awaitingServe = hud.state === "ready";

  // Never started: nobody prepared this match.
  if (hud.state === "intro") return <BackToSetup slug="rally" />;

  return (
    <LocalFrame
      slug="rally"
      paused={paused}
      onPause={(next) => {
        if (next !== paused) togglePause();
      }}
      onRestart={() => start(hud.level)}
      keepsGame
      end={
        over
          ? {
              title: hud.winner === 0 ? "Bien joué !" : "L’ordinateur gagne",
              text: `${hud.scores[0]} à ${hud.scores[1]}. Meilleur échange : ${hud.best}.`,
            }
          : null
      }
      players={[
        {
          id: "you",
          name: "Toi",
          info: "Rouge",
          color: RALLY_COLORS[0],
          active: awaitingServe && hud.server === 0,
        },
        {
          id: "computer",
          name: "Ordinateur",
          info: LEVELS[hud.level],
          color: RALLY_COLORS[1],
          active: awaitingServe && hud.server === 1,
        },
      ]}
      announcement={
        lastPoint && (
          <Announcement>
            {lastPoint.side === 0 ? "Point pour toi" : "Point pour l’ordinateur"}
            {" : "}
            {POINT_REASONS[lastPoint.reason] ?? lastPoint.reason}
          </Announcement>
        )
      }
      bottom={
        awaitingServe && hud.server === 0 ? (
          <BigButton onClick={serve}>À toi de servir</BigButton>
        ) : (
          <TurnMessage hint="Souris ou A / D pour bouger, maintiens pour frapper fort, P pour la pause.">
            {awaitingServe
              ? "L’ordinateur va servir"
              : `Échange ${hud.rally} · Record ${hud.best}`}
          </TurnMessage>
        )
      }
    >
      <div
        ref={court}
        onPointerMove={handlePointer}
        onPointerDown={handlePointerDown}
        onPointerUp={() => setPower(false)}
        onPointerLeave={() => setPower(false)}
        className="absolute inset-0 touch-none bg-[#738589] select-none"
      >
        <Canvas
          shadows="percentage"
          camera={RALLY_CAMERA}
          dpr={[1, 1.75]}
          gl={RALLY_RENDERER}
        >
          <color attach="background" args={["#738589"]} />
          <FrameCamera {...RALLY_FRAMING} />
          <RallyScene
            scores={hud.scores}
            scoreLabels={["TOI", "ORDI"]}
            read={() => ({
              ball: match.ball,
              near: { x: match.player.x, y: match.player.y, vx: match.player.vx },
              far: { x: match.cpu.x, y: match.cpu.y, vx: match.cpu.vx },
            })}
          />
        </Canvas>
      </div>
    </LocalFrame>
  );
}

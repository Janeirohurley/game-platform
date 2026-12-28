"use client";

import { useCallback, useEffect, useRef } from "react";
import type { Room } from "@colyseus/sdk";
import { Canvas } from "@react-three/fiber";

import { FrameCamera } from "@/components/game-frame/frame-camera";
import {
  Announcement,
  BigButton,
  TurnMessage,
} from "@/components/game-frame/game-frame";
import { isPageKey } from "@/components/game-frame/keys";
import { OnlineFrame } from "@/components/realtime/match";
import { useMatch } from "@/components/realtime/match/match-context";

import {
  RALLY_CAMERA,
  RALLY_FRAMING,
  RALLY_RENDERER,
  RallyScene,
} from "../components/rally-scene";
import { POINT_REASONS, RALLY_COLORS } from "../labels";
import { PADDLE_RANGE, TARGET_SCORE } from "../engine/constants";
import { useOnlineRally } from "./use-online-rally";

interface RallyRoomViewProps {
  room: Room;
  viewerUserId: string;
}

/**
 * Online Rally.
 *
 * The server runs the one simulation; this streams paddle intent and
 * draws the world it publishes. The far player's side is mirrored for
 * whoever plays it, so both people see their own paddle nearest them.
 */
export function RallyRoomView({
  room,
  viewerUserId,
}: RallyRoomViewProps) {
  const {
    view,
    side,
    matchState,
    scores,
    rally,
    best,
    mustServe,
    names,
    server: serverSide,
    winnerUserId,
    lastPoint,
    aim,
    setPower,
    serve,
  } = useOnlineRally(room, viewerUserId);

  const { lobby } = useMatch();
  const court = useRef<HTMLDivElement>(null);
  const held = useRef(new Set<string>());

  // Side 1 sits at the far end: flip its input and its camera so the
  // player still steers "their" paddle with the same gesture.
  const flip = side === 1 ? -1 : 1;

  const handlePointer = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      const box = court.current?.getBoundingClientRect();
      if (!box || box.width === 0) return;
      const ratio = (event.clientX - box.left) / box.width;
      aim((ratio * 2 - 1) * PADDLE_RANGE * flip);
    },
    [aim, flip],
  );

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
      if (["a", "d", "arrowleft", "arrowright"].includes(key)) {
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
  }, [serve, setPower]);

  // Held keys nudge the aim, same feel as the local game.
  const aimRef = useRef(0);
  useEffect(() => {
    let frame = 0;
    const step = () => {
      frame = requestAnimationFrame(step);
      const keys = held.current;
      let delta = 0;
      if (keys.has("a") || keys.has("arrowleft")) delta -= 6 / 120;
      if (keys.has("d") || keys.has("arrowright")) delta += 6 / 120;
      if (delta !== 0) {
        aimRef.current = Math.max(
          -PADDLE_RANGE,
          Math.min(PADDLE_RANGE, aimRef.current + delta * flip),
        );
        aim(aimRef.current);
      }
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [aim, flip]);

  // Scene reader: side 1 sees the table from the other end. Not
  // memoised — the scene calls it inside its own frame loop, so a fresh
  // closure each render costs nothing and keeps `side` current.
  const read = () => {
    const world = view.current;
    if (!world) {
      return {
        ball: { x: 0, y: 1.68, z: 4.32 },
        near: { x: 0, y: 1.52 },
        far: { x: 0, y: 1.52 },
      };
    }
    if (side !== 1) return world;
    return {
      ball: { x: -world.ball.x, y: world.ball.y, z: -world.ball.z },
      near: { x: -world.far.x, y: world.far.y },
      far: { x: -world.near.x, y: world.near.y },
    };
  };

  const over = matchState === "over";
  const forfeit = Math.max(...scores) < TARGET_SCORE;
  // The near side is always drawn first, in red, whoever plays it.
  // Before the start the seats tell the sides.
  const seat = [...lobby.players]
    .sort((a, b) => a.seat - b.seat)
    .findIndex(({ userId }) => userId === viewerUserId);
  const near = (side ?? seat) === 1 ? 1 : 0;
  const far = near === 0 ? 1 : 0;
  const nameOf = (which: 0 | 1) => (which === side ? "Toi" : names[which]);
  const server = matchState === "ready" ? serverSide : null;

  return (
    <OnlineFrame
      playerDetails={(player, seat) => {
        const which = seat === 0 ? 0 : 1;
        return {
          color: RALLY_COLORS[which === near ? 0 : 1],
          info: which === near ? "Rouge" : "Vert",
          active: server === which,
        };
      }}
      end={
        over
          ? {
              title:
                winnerUserId === ""
                  ? "Partie terminée"
                  : winnerUserId === viewerUserId
                    ? "Bien joué !"
                    : `${lobby.players.find(({ userId }) => userId === winnerUserId)?.name ?? "L’adversaire"} gagne`,
              text: `${forfeit ? "L’autre joueur est parti. " : ""}${scores[near]} à ${scores[far]}. Meilleur échange : ${best}.`,
            }
          : null
      }
      announcement={
        lastPoint && (
          <Announcement>
            {lastPoint.side === side
              ? "Point pour toi"
              : `Point pour ${names[lastPoint.side]}`}
            {" : "}
            {POINT_REASONS[lastPoint.reason] ?? lastPoint.reason}
          </Announcement>
        )
      }
      bottom={
        mustServe ? (
          <BigButton onClick={serve}>À toi de servir</BigButton>
        ) : (
          <TurnMessage
            hint={
              side === null
                ? undefined
                : "Souris ou A / D pour bouger, maintiens pour frapper fort, Espace pour servir."
            }
          >
            {server !== null
              ? `${names[server]} va servir`
              : `Échange ${rally} · Record ${best}`}
          </TurnMessage>
        )
      }
    >
      <div
        ref={court}
        onPointerMove={handlePointer}
        onPointerDown={(event) => {
          if (event.button > 0) return;
          handlePointer(event);
          setPower(true);
          serve();
        }}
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
            read={read}
            scores={[scores[near], scores[far]]}
            scoreLabels={[nameOf(near), nameOf(far)]}
          />
        </Canvas>
      </div>
    </OnlineFrame>
  );
}

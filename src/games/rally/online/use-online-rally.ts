"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Room } from "@colyseus/sdk";

import { Effects } from "../effects";
import { FIXED_STEP_SECONDS, PADDLE_RANGE, TABLE, clamp } from "../engine/constants";
import type { MatchState, Side } from "../engine/types";
import { measureSpeed, type Spot } from "../fall";

/** How often the client streams its paddle intent. */
const INPUT_INTERVAL_MS = 1000 / 30;
/** How fast rendered positions catch up to the server's, per second. */
const SMOOTHING = 14;
/** The last places of the ball, to know its speed at the end of a point. */
const PLACES = 6;
/** Before the start, the server sends zeros: everything waits in its place. */
const REST = {
  ballX: 0, ballY: 1.68, ballZ: 4.32,
  nearX: 0, nearY: 1.52, farX: 0, farY: 1.52,
};

interface RallyRoomState {
  matchState?: string;
  ballX?: number;
  ballY?: number;
  ballZ?: number;
  nearX?: number;
  nearY?: number;
  farX?: number;
  farY?: number;
  scoreNear?: number;
  scoreFar?: number;
  rally?: number;
  best?: number;
  server?: number;
  winnerUserId?: string;
  players?: Map<string, { userId: string; name: string; side: number }>;
}

/** What the renderer reads; mutated in place, never through React. */
export interface RallyView {
  state: MatchState;
  ball: Spot;
  near: { x: number; y: number; vx: number };
  far: { x: number; y: number; vx: number };
}

export interface OnlineRally {
  /**
   * The smoothed world. It is mutated every frame: read it inside the render
   * loop, never during a React render.
   */
  read: () => RallyView;
  /** What is drawn around the ball. */
  effects: Effects;
  /** The last ball has been watched: the end may be shown. */
  settled: boolean;
  /** The side this viewer plays, or null before the match starts. */
  side: Side | null;
  matchState: MatchState;
  scores: [number, number];
  rally: number;
  best: number;
  /** True when this viewer is the one who must serve. */
  mustServe: boolean;
  /** The same, for the hands: read when they press. */
  canServe: () => boolean;
  /** The side that serves next. */
  server: Side;
  names: [string, string];
  winnerUserId: string;
  lastPoint: { side: Side; reason: string } | null;
  /** Steer the paddle to a place, or by a step from where it is aimed. */
  aim: (x: number) => void;
  nudge: (dx: number) => void;
  setPower: (on: boolean) => void;
  serve: () => void;
}

/**
 * Mirrors an authoritative Rally room.
 *
 * The server owns the simulation; this sends paddle intent at a steady
 * rate and eases the rendered positions towards the ones it publishes,
 * so a 30 Hz patch stream still looks continuous. Nothing here decides
 * anything about the match.
 */
export function useOnlineRally(
  room: Room,
  viewerUserId: string,
): OnlineRally {
  const view = useRef<RallyView>({
    state: "intro",
    ball: { x: 0, y: 1.68, z: 4.32 },
    near: { x: 0, y: 1.52, vx: 0 },
    far: { x: 0, y: 1.52, vx: 0 },
  });
  const [effects] = useState(() => new Effects());
  const [settled, setSettled] = useState(true);
  const canServeNow = useRef(false);

  // Latest authoritative values, written by the state subscription.
  const target = useRef(REST);

  const intent = useRef({ target: 0, power: false });

  const [hud, setHud] = useState({
    matchState: "intro" as MatchState,
    scores: [0, 0] as [number, number],
    rally: 0,
    best: 0,
    server: 0,
    winnerUserId: "",
    side: null as Side | null,
    names: ["Joueur 1", "Joueur 2"] as [string, string],
  });
  const [lastPoint, setLastPoint] = useState<OnlineRally["lastPoint"]>(null);

  // --- Subscribe to the room ---
  useEffect(() => {
    let own: Side | null = null;
    let places: (Spot & { t: number })[] = [];

    const read = () => {
      const state = room.state as unknown as RallyRoomState;
      if (!state) return;

      const matchState = (state.matchState || "intro") as MatchState;
      target.current =
        matchState === "intro"
          ? REST
          : {
              ballX: state.ballX ?? REST.ballX,
              ballY: state.ballY ?? REST.ballY,
              ballZ: state.ballZ ?? REST.ballZ,
              nearX: state.nearX ?? REST.nearX,
              nearY: state.nearY ?? REST.nearY,
              farX: state.farX ?? REST.farX,
              farY: state.farY ?? REST.farY,
            };

      const roster = state.players ? [...state.players.values()] : [];
      const me = roster.find((p) => p.userId === viewerUserId);
      const near = roster.find((p) => p.side === 0);
      const far = roster.find((p) => p.side === 1);

      own = me ? (me.side === 1 ? 1 : 0) : null;
      if (matchState === "playing" && view.current.state !== "playing") {
        places = [];
        // Come back in the middle of a rally: nobody has just served.
        const served = view.current.state === "ready";
        effects.serve(served ? (state.server === 1 ? 1 : 0) : undefined);
        setLastPoint(null);
      }
      view.current.state = matchState;
      canServeNow.current = matchState === "ready" && own !== null && state.server === own;
      const { ballX: x, ballY: y, ballZ: z } = target.current;
      const last = places.at(-1);
      if (matchState === "playing" && (x !== last?.x || y !== last.y || z !== last.z)) {
        places = [...places, { x, y, z, t: performance.now() / 1000 }].slice(-PLACES);
      }

      setHud({
        matchState,
        scores: [state.scoreNear ?? 0, state.scoreFar ?? 0],
        rally: state.rally ?? 0,
        best: state.best ?? 0,
        server: state.server ?? 0,
        winnerUserId: state.winnerUserId ?? "",
        side: own,
        names: [near?.name || "Joueur 1", far?.name || "Joueur 2"],
      });
    };

    read();
    room.onStateChange(read);

    const stops = [
      room.onMessage("rallyPoint", (message: { side?: number; reason?: string; matchOver?: boolean }) => {
        if (typeof message?.side !== "number") return;
        const side = message.side === 1 ? 1 : 0;
        const reason = message.reason ?? "";
        setLastPoint({ side, reason });
        setSettled(false);
        // From where the ball is seen, so that it does not jump.
        effects.point(
          { ...view.current.ball, ...measureSpeed(places) },
          side,
          reason,
          own === 1 ? -1 : 1,
          message.matchOver === true,
        );
      }),
      room.onMessage("rallyHit", (message: { side?: number; powered?: boolean }) =>
        effects.hit(
          own !== null && message?.side === own,
          message?.side === 1 ? 1 : 0,
          message?.powered === true,
        ),
      ),
      room.onMessage("rallyNet", () => effects.net()),
      room.onMessage("rallyBounce", (message: { x?: number; z?: number }) => {
        if (typeof message?.x !== "number" || typeof message.z !== "number") return;
        effects.bounce({ x: message.x, y: TABLE.top, z: message.z });
      }),
    ];
    return () => {
      room.onStateChange.remove(read);
      stops.forEach((stop) => stop());
    };
  }, [room, viewerUserId, effects]);

  // --- Smooth rendered positions towards the server's ---
  useEffect(() => {
    let frame = 0;
    let previous = performance.now();
    let behind = 0;

    const k = FIXED_STEP_SECONDS * SMOOTHING;
    const step = () => {
      const v = view.current;
      const t = target.current;
      const falling = effects.fall !== null;
      effects.step(FIXED_STEP_SECONDS, v.state, v.ball);
      if (effects.fall) {
        const { x, y, z } = effects.fall.ball;
        v.ball = { x, y, z };
      } else if (falling) {
        // Back in the hand of who serves.
        v.ball = { x: t.ballX, y: t.ballY, z: t.ballZ };
      } else {
        v.ball.x += (t.ballX - v.ball.x) * k;
        v.ball.y += (t.ballY - v.ball.y) * k;
        v.ball.z += (t.ballZ - v.ball.z) * k;
      }
      v.near.vx = (t.nearX - v.near.x) * SMOOTHING;
      v.near.x += (t.nearX - v.near.x) * k;
      v.near.y += (t.nearY - v.near.y) * k;
      v.far.vx = (t.farX - v.far.x) * SMOOTHING;
      v.far.x += (t.farX - v.far.x) * k;
      v.far.y += (t.farY - v.far.y) * k;
    };

    const ease = (now: number) => {
      frame = requestAnimationFrame(ease);
      behind += Math.min((now - previous) / 1000, 0.25);
      previous = now;
      while (behind >= FIXED_STEP_SECONDS) {
        step();
        behind -= FIXED_STEP_SECONDS;
      }
      setSettled(effects.settled());
    };

    frame = requestAnimationFrame(ease);
    return () => cancelAnimationFrame(frame);
  }, [effects]);

  // --- Stream paddle intent at a steady rate ---
  useEffect(() => {
    const id = window.setInterval(() => {
      room.send("input", {
        target: intent.current.target,
        power: intent.current.power,
      });
    }, INPUT_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [room]);

  const aim = useCallback((x: number) => {
    intent.current.target = clamp(x, -PADDLE_RANGE, PADDLE_RANGE);
  }, []);

  const nudge = useCallback(
    (dx: number) => aim(intent.current.target + dx),
    [aim],
  );
  const read = useCallback(() => view.current, []);
  const canServe = useCallback(() => canServeNow.current, []);

  const setPower = useCallback((on: boolean) => {
    intent.current.power = on;
  }, []);

  const serve = useCallback(() => {
    room.send("serve", {});
  }, [room]);

  const mustServe =
    hud.side !== null && hud.matchState === "ready" && hud.server === hud.side;

  return {
    read,
    effects,
    settled,
    side: hud.side,
    matchState: hud.matchState,
    scores: hud.scores,
    rally: hud.rally,
    best: hud.best,
    mustServe,
    canServe,
    server: hud.server === 1 ? 1 : 0,
    names: hud.names,
    winnerUserId: hud.winnerUserId,
    lastPoint,
    aim,
    nudge,
    setPower,
    serve,
  };
}

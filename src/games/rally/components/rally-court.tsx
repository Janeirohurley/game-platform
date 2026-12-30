"use client";

import { useEffect, useMemo, useRef, type CSSProperties, type RefObject } from "react";

import { useFreeArea } from "@/components/game-frame/free-area";
import { cn } from "cn";

import { frameCourt, project, tableOutline } from "../court";
import type { Effects } from "../effects";
import { PADDLE_RANGE, TABLE, clamp } from "../engine/constants";
import type { MatchState } from "../engine/types";
import { fallOpacity, layerOf, type Spot } from "../fall";
import { paddleImage } from "../labels";
import styles from "./rally.module.css";

/** What the court reads at each picture, in the coordinates of the engine. */
export interface World {
  state: MatchState;
  ball: Spot;
  near: { x: number; y: number; vx: number };
  far: { x: number; y: number; vx: number };
}

export interface Notice {
  title: string;
  text: string;
  /** The point has just been given: the ball is still falling. */
  point?: boolean;
  lost?: boolean;
  /** Read out with it. */
  score?: string;
}

/** The size of the picture of a paddle, in metres, and how low its centre is. */
const PADDLE = { width: 1.275, height: 1.7, drop: 0.26 };
/** The ball is drawn bigger than it is. */
const BALL_SCALE = { haut: 1.7, large: 1.45 };
const BALL_MIN_PX = 15;
const SHADOW_MIN_PX = 9;
const TRAIL = [0, 1, 2, 3, 4];

interface Size {
  width: number;
  height: number;
}

/**
 * The hall: pictures, and the few things that move on them. Everything that
 * moves is written straight on the elements, never through React.
 */
export function RallyCourt({
  court,
  cursor,
  effects,
  read,
  flip = 1,
  notice,
}: {
  court: RefObject<HTMLDivElement | null>;
  /** The cursor of the touch zone. */
  cursor: RefObject<HTMLSpanElement | null>;
  effects: Effects;
  /** Stable. */
  read: () => World;
  /** -1 for who plays the far side: their paddle is near them too. */
  flip?: 1 | -1;
  notice: Notice | null;
}) {
  const area = useFreeArea();
  const view = useMemo(
    () => area && frameCourt(area.frameWidth, area.frameHeight, area),
    [area],
  );

  // The size of each thing where it is the biggest: then it is only scaled.
  const sizes = useMemo(() => {
    if (!view) return null;
    const { camera } = view;
    const near = project(camera, 0, 1.5, TABLE.paddleZ).k * view.scale;
    const far = project(camera, 0, 1.5, -TABLE.paddleZ).k * view.scale;
    const ground = project(camera, 0, 0, TABLE.paddleZ).k * view.scale;
    const radius = TABLE.ballRadius * BALL_SCALE[camera.name];
    const box = (width: number, height: number, k: number): Size => ({
      width: width * k,
      height: height * k,
    });
    return {
      radius,
      near: box(PADDLE.width, PADDLE.height, near),
      far: box(PADDLE.width, PADDLE.height, far),
      nearShadow: box(1.15, 0.42 * camera.sin + 0.12, ground),
      ball: box(radius * 2, radius * 2, near),
      shadow: box(radius * 3.4, radius * 3.4 * camera.sin, near),
    };
  }, [view]);

  const hall = useRef<HTMLImageElement>(null);
  const table = useRef<HTMLImageElement>(null);
  const net = useRef<HTMLImageElement>(null);
  const near = useRef<HTMLImageElement>(null);
  const far = useRef<HTMLImageElement>(null);
  const nearShadow = useRef<HTMLSpanElement>(null);
  const ball = useRef<HTMLImageElement>(null);
  const shadow = useRef<HTMLSpanElement>(null);
  const ring = useRef<HTMLSpanElement>(null);
  const trail = useRef<HTMLSpanElement>(null);
  const message = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (!view || !sizes) return;
    const { camera, scale } = view;
    const { radius } = sizes;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    effects.look(view.floor, view.aside);

    let frame = 0;
    let previous = performance.now();
    let rise = 0;

    const at = ({ x, y, z }: Spot) => {
      const p = project(camera, x, y, z);
      return { x: view.x + p.x * scale, y: view.y + rise + p.y * scale, k: p.k * scale };
    };
    /** Puts the centre of an element there. `width`, `height` in metres. */
    const place = (
      element: HTMLElement,
      base: Size,
      spot: Spot,
      width: number,
      height: number,
      { min = 0, turn = 0 } = {},
    ) => {
      const p = at(spot);
      const w = Math.max(min, width * p.k);
      const h = (height / width) * w;
      element.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) rotate(${turn.toFixed(3)}rad) scale(${(w / base.width).toFixed(3)}, ${(h / base.height).toFixed(3)})`;
    };
    const mirrored = (spot: Spot): Spot =>
      flip === 1 ? spot : { x: -spot.x, y: spot.y, z: -spot.z };

    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      const dt = Math.min((now - previous) / 1000, 0.25);
      previous = now;

      const world = read();
      const { fall } = effects;
      const spot = mirrored(fall ? fall.ball : world.ball);
      const mine = flip === 1 ? world.near : world.far;
      const theirs = flip === 1 ? world.far : world.near;

      // On a low screen the hall moves up to show the floor on this side.
      const goal =
        fall && fall.side > 0 && Math.abs(fall.ball.z) > TABLE.halfLength && !calm
          ? view.rise
          : 0;
      rise += (goal - rise) * Math.min(1, dt * 9);
      if (Math.abs(goal - rise) < 0.3) rise = goal;
      for (const { current } of [hall, table, net]) {
        if (current) current.style.transform = rise ? `translateY(${rise.toFixed(1)}px)` : "";
      }

      for (const [ref, paddle, z, base] of [
        [near, mine, TABLE.paddleZ, sizes.near],
        [far, theirs, -TABLE.paddleZ, sizes.far],
      ] as const) {
        if (!ref.current) continue;
        place(
          ref.current,
          base,
          {
            x: paddle.x * flip,
            y: paddle.y - PADDLE.drop * camera.cos,
            z: z + PADDLE.drop * camera.sin,
          },
          PADDLE.width,
          PADDLE.height,
          { turn: clamp(paddle.vx * flip * 0.06, -0.5, 0.5) },
        );
      }
      if (nearShadow.current) {
        place(
          nearShadow.current,
          sizes.nearShadow,
          { x: mine.x * flip, y: 0, z: TABLE.paddleZ },
          1.15,
          0.42 * camera.sin + 0.12,
        );
      }

      const above =
        Math.abs(spot.x) <= TABLE.halfWidth &&
        Math.abs(spot.z) <= TABLE.halfLength &&
        spot.y >= TABLE.top;
      const ground = above ? TABLE.top : 0;
      const height = clamp((spot.y - ground) / 1.6, 0, 1);
      const seen = fall && world.state !== "over" ? fallOpacity(fall) : 1;
      if (shadow.current) {
        const { style } = shadow.current;
        const width = radius * (2.1 + height * 1.3);
        place(
          shadow.current,
          sizes.shadow,
          { x: spot.x, y: ground + 0.01, z: spot.z },
          width,
          width * camera.sin,
          { min: SHADOW_MIN_PX },
        );
        style.opacity = ((0.6 - height * 0.34) * seen).toFixed(2);
        style.zIndex = above ? (spot.z < 0 ? "4" : "7") : "1";
      }
      if (ball.current) {
        const { style } = ball.current;
        const layer = fall ? layerOf(spot) : "table";
        place(ball.current, sizes.ball, spot, radius * 2, radius * 2, { min: BALL_MIN_PX });
        style.opacity = seen.toFixed(2);
        style.zIndex =
          layer === "behind" ? "2" : layer === "front" ? "12" : spot.z < 0 ? "5" : "8";
      }

      if (trail.current) {
        trail.current.dataset.red = String(effects.red);
        for (const index of TRAIL) {
          const dot = trail.current.children[index] as HTMLElement;
          const past = effects.trail[effects.trail.length - 1 - (index + 1) * 3];
          dot.hidden = !past || world.state !== "playing" || fall !== null;
          if (dot.hidden) continue;
          const spot = mirrored(past);
          const width = radius * 2 * (0.86 - index * 0.11);
          place(dot, sizes.ball, spot, width, width);
          dot.style.zIndex = spot.z < 0 ? "4" : "7";
        }
      }

      if (ring.current) {
        const { ring: bounce } = effects;
        const { style } = ring.current;
        ring.current.hidden = !bounce;
        if (bounce) {
          // Its line keeps the same width: sized, not scaled.
          const p = at(mirrored({ ...bounce, y: bounce.y + 0.01 }));
          const width = (0.3 + bounce.time * 2.4) * p.k;
          style.width = `${width.toFixed(1)}px`;
          style.height = `${(width * camera.sin).toFixed(1)}px`;
          style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) translate(-50%, -50%)`;
          style.opacity = Math.max(0, 0.9 - bounce.time * 2.6).toFixed(2);
          style.zIndex = bounce.y === 0 ? "1" : "4";
        }
      }

      if (cursor.current) {
        cursor.current.style.left = `${(50 + ((mine.x * flip) / PADDLE_RANGE) * 50).toFixed(1)}%`;
      }
      // The ball ends far away: the message goes on this half of the table.
      if (message.current) {
        message.current.style.top =
          message.current.dataset.point && fall && fall.side < 0
            ? `${(at({ x: 0, y: TABLE.top, z: 1.55 }).y - 38).toFixed(0)}px`
            : "";
      }
    };

    draw(previous);
    return () => cancelAnimationFrame(frame);
  }, [view, sizes, effects, read, flip, cursor]);

  const picture = (): CSSProperties | undefined =>
    view
      ? {
          left: view.x,
          top: view.y,
          width: view.camera.W * view.scale,
          height: view.camera.H * view.scale,
        }
      : undefined;
  const centred = ({ width, height }: Size): CSSProperties => ({
    width,
    height,
    margin: `${-height / 2}px 0 0 ${-width / 2}px`,
  });

  return (
    <>
      <div ref={court} aria-hidden className={styles.salle}>
        {view && sizes && (
          // Already at their size, and moved by hand.
          /* eslint-disable @next/next/no-img-element */
          <>
            <img ref={hall} src={`/rally/salle-${view.camera.name}.webp`} alt="" style={picture()} />
            <img
              ref={table}
              src={`/rally/salle-${view.camera.name}.webp`}
              alt=""
              className={styles.table}
              style={{ ...picture(), clipPath: tableOutline(view.camera) }}
            />
            <span ref={nearShadow} className={styles.ombreRaquette} style={centred(sizes.nearShadow)} />
            <img ref={far} src={paddleImage("far")} alt="" className={styles.loin} style={centred(sizes.far)} />
            <span ref={ring} hidden className={styles.rebond} />
            <span ref={shadow} className={styles.ombre} style={centred(sizes.shadow)} />
            <span ref={trail} className={styles.trace}>
              {TRAIL.map((index) => (
                <span
                  key={index}
                  hidden
                  style={{ ...centred(sizes.ball), opacity: 0.62 - index * 0.1 }}
                />
              ))}
            </span>
            <img ref={ball} src="/rally/balle.webp" alt="" className={styles.balle} style={centred(sizes.ball)} />
            <img
              ref={net}
              src={`/rally/filet-${view.camera.name}.webp`}
              alt=""
              className={styles.filet}
              style={picture()}
            />
            <img ref={near} src={paddleImage("near")} alt="" className={styles.pres} style={centred(sizes.near)} />
          </>
          /* eslint-enable @next/next/no-img-element */
        )}
      </div>
      <div role="status">
        {notice && (
          <p
            ref={message}
            data-point={notice.point || undefined}
            className={cn(styles.annonce, notice.lost && styles.perdu)}
          >
            <strong>{notice.title}</strong>
            <span>{notice.text}</span>
            {notice.score && <span className="sr-only">{notice.score}</span>}
          </p>
        )}
      </div>
    </>
  );
}

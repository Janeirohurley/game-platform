"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";

import { FOCUS } from "@/components/arcade-styles";
import { CoinTable } from "@/components/coins";
import { effectsOn } from "@/lib/game-effects";
import { playSound } from "@/lib/sounds";
import { cn } from "cn";
import s from "./frozen.module.css";

const at = (i: number, more?: Record<string, string>) => ({ "--i": i, ...more }) as CSSProperties;

/** Links seen from the front and from the side, one after the other. */
function Chain({ x, y, turn, links }: { x: number; y: number; turn: number; links: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${turn})`}>
      {Array.from({ length: links }, (_, i) => {
        const left = (i - (links - 1) / 2) * 27;
        return i % 2 ? (
          <g key={i}>
            <rect x={left - 20} y="-5.5" width="40" height="13" rx="6.5" fill="#14102b" opacity=".45" />
            <rect x={left - 20} y="-7" width="40" height="12" rx="6" fill="#c9d3e6" />
            <rect x={left - 14} y="-5" width="28" height="3.5" rx="1.7" fill="#fff" />
          </g>
        ) : (
          <g key={i} fill="none">
            <rect x={left - 19} y="-11" width="38" height="26" rx="13" stroke="#14102b" strokeWidth="9" opacity=".4" />
            <rect x={left - 19} y="-13" width="38" height="26" rx="13" stroke="#8d9ab8" strokeWidth="9" />
            <path d={`M${left - 9} -14H${left + 9}`} stroke="#eef4ff" strokeWidth="3.5" strokeLinecap="round" />
          </g>
        );
      })}
    </g>
  );
}

/** Under the front edge of the table: where, and how long. */
const ICICLES = [
  [-318, 26], [-282, 48], [-243, 30], [-206, 62], [-160, 36], [-118, 54], [-70, 30], [-26, 66],
  [22, 38], [64, 58], [112, 30], [152, 60], [198, 40], [240, 54], [280, 28], [316, 38],
];
const SHARDS = [
  [-150, -90], [-190, 10], [-120, 90], [-50, -140], [40, -150], [130, -100], [190, -10], [140, 80], [30, 120], [-70, 130],
];
const FLAKES = [230, 700, 340, 610, 420, 770, 280, 540];

const CRACKS = ["M493 470L440 420 452 372 398 330", "M493 470L560 430 548 392 640 350", "M493 470L420 500 372 488 250 540", "M493 470L570 505 610 492 740 530", "M493 470L500 540 478 566 496 612"];
/** How long the ice takes to fall (.free in frozen.module.css). */
const THAW_MS = 1_900;

/** On the same table as the coins, for an account which cannot come in. */
function Pawns() {
  return (
    <svg viewBox="133 330 720 283" aria-hidden="true" className="w-full overflow-visible">
      <ellipse cx="493" cy="512" rx="360" ry="100" fill="#271862" />
      <image href="/home/pawn-green.svg" x="285" y="370" width="122" height="168" />
      <image href="/home/pawn-yellow.svg" x="579" y="370" width="122" height="168" />
      <image href="/home/pawn-red.svg" x="417" y="318" width="152" height="209" />
    </svg>
  );
}

/**
 * The coins, or the pawns, which freeze, are chained and locked. Pressing the
 * padlock asks if it is over: then the ice breaks, else it shakes.
 */
export function FrozenCoins({
  what = "coins",
  empty = false,
  check,
  onFree,
  className,
}: {
  what?: "coins" | "pawns";
  empty?: boolean;
  /** True: nothing holds it any more. An error says why nobody knows. */
  check: () => Promise<boolean>;
  /** Once the ice has fallen. */
  onFree: () => void;
  className?: string;
}) {
  const held = useRef<SVGGElement>(null);
  const [presses, setPresses] = useState(0);
  const [answer, setAnswer] = useState<string | null>(null);
  const [free, setFree] = useState(false);
  const busy = useRef(false);
  const end = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(end.current), []);

  const press = async () => {
    if (busy.current) return;
    busy.current = true;
    let over = false;
    setAnswer("On vérifie…");
    try {
      over = await check();
      setAnswer(over ? "C’est débloqué !" : "Toujours bloqué");
    } catch (error) {
      setAnswer(error instanceof Error && error.message ? error.message : "Réessaie dans un moment.");
    }
    if (over) {
      setFree(true);
      setPresses((count) => count + 1);
      playSound("thaw");
      end.current = setTimeout(onFree, THAW_MS);
      return;
    }
    busy.current = false;
    playSound("iceNo");
    setPresses((count) => count + 1);
    if (!effectsOn()) return;
    held.current?.animate(
      [0, -7, 6, -5, 4, -2, 0].map((turn) => ({ transform: `rotate(${turn}deg) translateY(${Math.abs(turn)}px)` })),
      { duration: 420, easing: "ease-out" },
    );
  };

  return (
    <div className={cn(s.scene, free && s.free, className)}>
      <div className={s.coins}>
        {what === "pawns" ? <Pawns /> : <CoinTable empty={empty} className="w-full" />}
      </div>
      <svg viewBox="133 330 720 283" aria-hidden="true" className={s.over}>
        <g className={s.hit}>
          <g className={s.sheet}>
            <ellipse cx="493" cy="512" rx="360" ry="100" fill="#bfe9ff" opacity=".2" />
            <path d="M133 512A360 100 0 0 0 853 512" fill="none" stroke="#e6f7ff" strokeWidth="9" strokeLinecap="round" opacity=".9" />
          </g>
          {ICICLES.map(([x, long], i) => {
            const y = 512 + 100 * Math.sqrt(1 - (x / 360) ** 2);
            return (
              <g key={x} className={s.ice} style={at(i)}>
                <path d={`M${493 + x - 12} ${y - 5}Q${493 + x - 3} ${y + long * 0.5} ${493 + x} ${y + long}Q${493 + x + 4} ${y + long * 0.5} ${493 + x + 12} ${y - 5}Z`} fill="#cdefff" />
                <path d={`M${493 + x - 5} ${y}L${493 + x - 1} ${y + long * 0.6}`} stroke="#fff" strokeWidth="3" strokeLinecap="round" />
              </g>
            );
          })}
          <g className={s.sheet} fill="#d9f3ff" stroke="#fff" strokeWidth="2.5" strokeLinejoin="round" opacity=".62">
            <path d="M428 352l30-24 40 8 38-14 26 22-14 26-42 8-46-4Z" />
            <path d="M552 396l28-20 38 6 32 2 20 20-30 18-50 2Z" />
            <path d="M322 440l26-18 34 6 30-4 22 18-28 18-54 2Z" />
          </g>
          <g ref={held} style={{ transformOrigin: "493px 440px" }}>
            <g className={s.left}>
              <Chain x={493} y={470} turn={14} links={25} />
            </g>
            <g className={s.right}>
              <Chain x={493} y={470} turn={-14} links={25} />
            </g>
            <g className={s.lock} style={{ transformOrigin: "493px 470px" }}>
              <g transform="translate(493 480)">
                <g className={s.shackle}>
                  <path d="M-33 -38V-66a33 33 0 0 1 66 0V-38" fill="none" stroke="#14102b" strokeWidth="25" />
                  <path d="M-33 -38V-66a33 33 0 0 1 66 0V-38" fill="none" stroke="#c9d3e6" strokeWidth="16" />
                  <path d="M-36 -46V-66a36 36 0 0 1 22 -33" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" />
                </g>
                <rect x="-62" y="-46" width="124" height="106" rx="22" fill="#14102b" />
                <rect x="-56" y="-40" width="112" height="94" rx="17" fill="#a92318" />
                <rect x="-56" y="-40" width="112" height="82" rx="17" fill="#e23a2b" />
                <path d="M-42 -28H12" stroke="#ffb3a8" strokeWidth="7" strokeLinecap="round" />
                <circle cy="-5" r="13" fill="#14102b" />
                <path d="M-6 0H6L10 28H-10Z" fill="#14102b" />
                <path d="M-62 -26q6 -26 28 -22 12 -10 26 -2 14 -8 26 0 20 -8 30 2 14 4 14 22 -10 10 -18 -2 -10 14 -20 0 -10 12 -22 0 -12 14 -24 0 -12 12 -20 0 -10 12 -20 2Z" fill="#eefaff" />
              </g>
            </g>
          </g>
          {CRACKS.map((path) => (
            <path key={path} className={s.crackle} d={path} pathLength={1} fill="none" stroke="#fff" strokeWidth="7" strokeLinejoin="bevel" />
          ))}
          <g key={presses} className={presses ? s.again : undefined} fill="#e6f7ff">
            {SHARDS.map(([x, y], i) => (
              <g key={i} transform={`translate(${493 + x * 0.3} ${470 + y * 0.3})`}>
                <path className={s.shard} style={at(i, { "--x": `${x}px`, "--y": `${y}px` })} d={i % 2 ? "M0-13 9 8-8 6Z" : "M-9-6 11-3-2 12Z"} />
              </g>
            ))}
          </g>
          {FLAKES.map((x, i) => (
            <circle key={x} className={s.flake} style={at(i)} cx={x} cy="330" r={i % 3 ? 3.5 : 5.5} fill="#fff" />
          ))}
          <path className={s.glint} d="M470 360l34 0-46 190-34 0Z" fill="#fff" opacity="0" />
        </g>
      </svg>
      {!free && <button type="button" onClick={() => void press()} aria-label="Toucher le cadenas pour vérifier" className={cn(s.press, FOCUS)} />}
      <div role="status">
        {answer && (
          <span key={`${answer}${presses}`} data-free={free || undefined} className={s.answer}>
            {answer}
          </span>
        )}
      </div>
    </div>
  );
}

/** One feather of frost, from the corner: a stem and its branches, smaller and smaller. */
function feather(angle: number, long: number): string {
  const line = (x: number, y: number, turn: number, size: number, depth: number): string => {
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
    let path = `M${x.toFixed(1)} ${y.toFixed(1)}l${(cos * size).toFixed(1)} ${(sin * size).toFixed(1)}`;
    if (depth === 0) return path;
    for (let step = 1; step < 8; step += 1) {
      const far = (step / 8) * size;
      for (const side of [-1, 1]) {
        const next = (size - far) * 0.38;
        // Too short to carry branches of its own.
        path += line(x + cos * far, y + sin * far, turn + side * 0.95, next, next < 24 ? 0 : depth - 1);
      }
    }
    return path;
  };
  return line(0, 0, angle, long, 2);
}
const FERN = [feather(0.25, 290), feather(0.78, 330), feather(1.32, 290)];
const CORNERS = ["top-0 left-0", "top-0 right-0 -scale-x-100", "bottom-0 left-0 -scale-y-100", "right-0 bottom-0 -scale-100"];

/** Frost on the edges of the screen. `once`: it comes and melts. */
export function Frost({ once }: { once?: boolean }) {
  return (
    <div aria-hidden="true" className={cn(s.frost, once && s.once)}>
      {CORNERS.map((corner) => (
        <svg key={corner} viewBox="0 0 340 340" className={cn(s.fern, corner)} fill="none" stroke="#e6f7ff" strokeWidth="1.6" strokeLinecap="round" opacity=".8">
          {FERN.map((path) => (
            <path key={path} d={path} pathLength={1} />
          ))}
        </svg>
      ))}
    </div>
  );
}

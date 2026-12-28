"use client";

import { useEffect, useRef, type CSSProperties } from "react";

import { PAWNS, Pawn } from "./drawings";
import { walk, type Cell } from "./track";

const COLORS = Object.keys(PAWNS) as (keyof typeof PAWNS)[];
const STEP_MS = 70;

/**
 * Decorative track, drawn in cells of 100 units. A pawn walks it once on
 * arrival, or follows the scroll when the page is taller than the screen.
 */
export function BoardPath({
  corners,
  steps,
  pawns,
  className,
}: {
  corners: Cell[];
  /** Index of the step next to each stretch between two corners. */
  steps: number[];
  pawns: { color: keyof typeof PAWNS; at: Cell }[];
  className: string;
}) {
  const svg = useRef<SVGSVGElement>(null);
  const cells = walk(corners);
  const last = cells[cells.length - 1];
  const duration = (cells.length - 2) * STEP_MS;

  useEffect(() => {
    const follow = () => {
      const root = document.documentElement;
      const room = root.scrollHeight - window.innerHeight;
      if (room < 80) return;
      const progress = Math.min(1, Math.max(0, window.scrollY / room));
      for (const animation of svg.current?.getAnimations({ subtree: true }) ?? []) {
        animation.pause();
        animation.currentTime = progress * duration;
      }
    };
    follow();
    window.addEventListener("scroll", follow, { passive: true });
    window.addEventListener("resize", follow);
    return () => {
      window.removeEventListener("scroll", follow);
      window.removeEventListener("resize", follow);
    };
  }, [duration]);

  // Colour every third cell; the stretch it belongs to gives the colour.
  const ends = corners.map(([x, y]) =>
    cells.findIndex((cell) => cell[0] === x && cell[1] === y),
  );
  const fill = (index: number) =>
    index % 3 === 1
      ? PAWNS[COLORS[steps[ends.findIndex((end) => end >= index) - 1]]][0]
      : "#fff";

  const feet = ([x, y]: Cell) => [x * 100 + 50, y * 100 + 80] as const;
  const route = cells
    .slice(0, -1)
    .map((cell) => feet(cell).join(" "))
    .join("L");

  return (
    <svg
      ref={svg}
      aria-hidden
      viewBox={`0 0 ${Math.max(...cells.map(([x]) => x + 1)) * 100} ${(last[1] + 1) * 100}`}
      className={className}
    >
      {cells.slice(0, -1).map(([x, y], index) => (
        <g key={`${x}-${y}`} transform={`translate(${x * 100} ${y * 100})`}>
          <rect x="5" y="14" width="90" height="86" rx="16" fill="#14102b" opacity=".4" />
          <rect x="5" y="4" width="90" height="88" rx="16" fill={fill(index)} />
        </g>
      ))}
      <g transform={`translate(${last[0] * 100} ${last[1] * 100})`}>
        <rect x="5" y="14" width="90" height="86" rx="16" fill="#b87c00" />
        <rect x="5" y="4" width="90" height="88" rx="16" fill="#ffd54a" />
        <path
          fill="#14102b"
          d="M50 16l9.7 20.5 22.5 2.9-16.5 15.5 4.2 22.3L50 66.3 30.1 77.2l4.2-22.3-16.5-15.5 22.5-2.9z"
        />
      </g>

      {pawns.map(({ color, at }) => (
        <g key={color} transform={`translate(${feet(at).join(" ")})`}>
          <Pawn color={color} />
        </g>
      ))}
      <g
        className="board-walk"
        style={
          {
            "--route": `path("M${route}")`,
            "--walk": `${duration}ms`,
            "--hop": `${STEP_MS}ms`,
            "--hops": cells.length - 2,
          } as CSSProperties
        }
      >
        <g>
          <Pawn color="green" />
        </g>
      </g>
    </svg>
  );
}

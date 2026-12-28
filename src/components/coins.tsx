import { useId } from "react";

import { cn } from "cn";

const STAR =
  "M0-10 2.35-3.24 9.51-3.09 3.8 1.24 5.88 8.09 0 4 -5.88 8.09 -3.8 1.24 -9.51-3.09 -2.35-3.24Z";
const TABLE = "#271862";
const SHADOW = "#1e1250";

const TONES = {
  gold: { top: "#ffd54a", side: "#c98a05", mark: "#f3d98c", ring: "#fff0b8", star: "#b87c00" },
  purple: { top: "#7a5cf0", side: "#4b30b8", mark: "#947df0", ring: "#a996f9", star: "#fff" },
};

/** How far each coin sits from the one below, from the top coin down. */
const SHIFTS = [0, -0.045, 0.025, -0.022, 0.045, 0, -0.045];

/** A pile of coins; x and y are the middle of the top one. */
function Pile({
  x,
  y,
  r,
  size,
  tone,
}: {
  x: number;
  y: number;
  r: number;
  size: number;
  tone: keyof typeof TONES;
}) {
  const { top, side, mark, ring, star } = TONES[tone];
  const ry = r * 0.41;
  const thick = r * 0.381;

  return (
    <g transform={`translate(${x} ${y})`}>
      <ellipse cy={size * thick + ry * 0.12} rx={r * 1.19} ry={ry * 1.24} fill={SHADOW} />
      {SHIFTS.slice(0, size)
        .map((shift, i) => (
          <g key={i} transform={`translate(${shift * r} ${i * thick})`}>
            <path
              d={`M${-r} 0V${thick}A${r} ${ry} 0 0 0 ${r} ${thick}V0Z`}
              fill={side}
            />
            {[-0.6, 0, 0.6].map((at) => (
              <rect
                key={at}
                x={(at - 0.1) * r}
                y={ry * Math.sqrt(1 - at * at) - 2}
                width={r * 0.2}
                height={thick + 1}
                fill={mark}
              />
            ))}
            <ellipse rx={r} ry={ry} fill={top} />
          </g>
        ))
        .reverse()}
      <ellipse rx={r * 0.8} ry={ry * 0.8} fill="none" stroke={ring} strokeWidth={r * 0.04} />
      <path d={STAR} transform={`scale(${r * 0.045} ${r * 0.0205})`} fill={star} />
    </g>
  );
}

/** The dashed place where the coins will be. */
function EmptyPlace({ line, fill }: { line: string; fill: string }) {
  return (
    <>
      <ellipse
        rx="163"
        ry="57"
        fill="none"
        stroke={line}
        strokeWidth="6.5"
        strokeDasharray="25 16.2"
      />
      <ellipse rx="105" ry="34" fill={fill} />
    </>
  );
}

/** The coins on their table, or an empty place at 0 point. */
export function CoinTable({ empty, className }: { empty: boolean; className?: string }) {
  return (
    <svg viewBox="133 330 720 283" aria-hidden="true" className={className}>
      <ellipse cx="493" cy="512" rx="360" ry="100" fill={TABLE} />
      {empty ? (
        <g transform="translate(493 512)">
          <g className="max-lg:-translate-y-5">
            <EmptyPlace line="#ffd54a" fill={SHADOW} />
          </g>
        </g>
      ) : (
        <>
          <Pile x={379} y={442} r={55} size={3} tone="purple" />
          <Pile x={610.5} y={394} r={55} size={5} tone="gold" />
          <Pile x={492.5} y={362.5} r={65} size={7} tone="gold" />
          <Pile x={343} y={551} r={50} size={1} tone="gold" />
          <Pile x={645} y={529} r={50} size={2} tone="purple" />
        </>
      )}
    </svg>
  );
}

export function NoCoins({ className }: { className?: string }) {
  return (
    <svg viewBox="-167 -61 334 122" aria-hidden="true" className={className}>
      <EmptyPlace line="#c8c0e2" fill="#eeeaf1" />
    </svg>
  );
}

export function TwoPiles({ className }: { className?: string }) {
  return (
    <svg viewBox="1302 500 180 158" aria-hidden="true" className={className}>
      <Pile x={1428} y={522.5} r={46} size={5} tone="gold" />
      <Pile x={1351.5} y={589} r={39.5} size={3} tone="purple" />
    </svg>
  );
}

/** One coin seen from the front. */
export function Coin({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 52 56" aria-hidden="true" className={cn("shrink-0", className)}>
      <circle cx="26" cy="30" r="26" fill="#b87c00" />
      <circle cx="26" cy="26" r="26" fill="#ffd54a" />
      <circle cx="26" cy="26" r="21" fill="none" stroke="#fff0b8" strokeWidth="2" />
      <path d={STAR} transform="translate(26 26.5) scale(1.3)" fill="#b87c00" />
    </svg>
  );
}

/** The drawn face shown while a player has no picture. */
export function DrawnFace({ className }: { className?: string }) {
  const id = useId();
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className={className}>
      <clipPath id={id}>
        <circle cx="24" cy="24" r="24" />
      </clipPath>
      <g clipPath={`url(#${id})`}>
        <path d="M0 0H48V48H0Z" fill="#ffe2a0" />
        <path d="M9 50C10 43 16 41 24 41S38 43 39 50Z" fill="#1f7fe0" />
        <path d="M20 31H28V40Q24 43 20 40Z" fill="#7d4b2f" />
        <path d="M14 20C14 10 34 10 34 20 34 29 30 35 24 35S14 29 14 20Z" fill="#8d5a3b" />
        <path
          d="M12.500 21C11.500 12 17 9 24 9S36.500 12 35.500 21C34.500 17 32 14.500 24 14.500S13.500 17 12.500 21Z"
          fill="#1d1424"
        />
        <circle cx="20" cy="23" r="1.300" fill="#1d1424" />
        <circle cx="28" cy="23" r="1.300" fill="#1d1424" />
        <path
          d="M20.500 28Q24 31 27.500 28"
          fill="none"
          stroke="#1d1424"
          strokeWidth="1.200"
          strokeLinecap="round"
        />
      </g>
    </svg>
  );
}

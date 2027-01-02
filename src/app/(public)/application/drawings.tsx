import type { ReactNode } from "react";

import { Pawn } from "../how-it-works/drawings";

const INK = "#14102b";

/** The same size for the six drawings: one for each step. */
const Scene = ({ children }: { children: ReactNode }) => (
  <svg viewBox="0 0 120 92" aria-hidden="true" className="size-full">
    {children}
  </svg>
);

/** The yellow button, pressed. */
const Download = () => (
  <Scene>
    <rect x="14" y="32" width="92" height="38" rx="12" fill="#b87c00" />
    <rect x="14" y="26" width="92" height="38" rx="12" fill="#ffd54a" />
    <path d="M60 34v15M53 43l7 7 7-7M49 56h22" fill="none" stroke={INK} strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
  </Scene>
);

/** The setting of Android, switched on. */
const Allow = () => (
  <Scene>
    <rect x="12" y="20" width="96" height="58" rx="13" fill={INK} opacity=".22" />
    <rect x="12" y="15" width="96" height="58" rx="13" fill="#fff" />
    <rect x="22" y="26" width="42" height="6" rx="3" fill={INK} />
    <rect x="22" y="37" width="28" height="5" rx="2.5" fill="#c4bbe0" />
    <rect x="22" y="54" width="34" height="6" rx="3" fill="#c4bbe0" />
    <rect x="68" y="44" width="32" height="19" rx="9.5" fill="#12a35a" />
    <circle cx="90.5" cy="53.5" r="7" fill="#fff" />
  </Scene>
);

/** The dice comes down on the phone. */
const Arrive = () => (
  <Scene>
    <rect x="34" y="40" width="52" height="60" rx="11" fill={INK} />
    <rect x="39" y="45" width="42" height="55" rx="7" fill="#33207a" />
    <ellipse cx="60" cy="74" rx="17" ry="4" fill={INK} opacity=".45" />
    <image href="/home/dice.svg" x="37" y="16" width="46" height="48" />
    <path d="M24 24v14M16 34v10M96 24v14M104 34v10" stroke="#fff" strokeWidth="4" strokeLinecap="round" opacity=".75" />
  </Scene>
);

/** The site open in the browser of the iPhone, its address at the foot. */
const Open = () => (
  <Scene>
    <rect x="24" y="12" width="72" height="74" rx="12" fill={INK} opacity=".22" />
    <rect x="24" y="8" width="72" height="74" rx="12" fill="#fff" />
    <path d="M24 20a12 12 0 0 1 12-12h48a12 12 0 0 1 12 12v39H24z" fill="#33207a" />
    <image href="/home/dice.svg" x="46" y="18" width="29" height="30" />
    <rect x="32" y="65" width="56" height="10" rx="5" fill="#e0d9fa" />
    <rect x="45" y="68.5" width="30" height="3" rx="1.5" fill="#5b3fd0" />
  </Scene>
);

/** The square and its arrow: what to look for on the screen. */
const Share = () => (
  <Scene>
    <rect x="30" y="17" width="60" height="64" rx="16" fill={INK} opacity=".22" />
    <rect x="30" y="12" width="60" height="64" rx="16" fill="#fff" />
    <path d="M60 52V24M51.5 32.5 60 24l8.5 8.5M52 41h-3a3 3 0 0 0-3 3v17a3 3 0 0 0 3 3h22a3 3 0 0 0 3-3V44a3 3 0 0 0-3-3h-3" fill="none" stroke="#1f7fe0" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
  </Scene>
);

/** The dice takes its place among the others. */
const Add = () => (
  <Scene>
    {[18, 50, 82].flatMap((x) => [16, 48].map((y) => <rect key={`${x}-${y}`} x={x} y={y} width="24" height="24" rx="7" fill="#fff" opacity=".28" />))}
    <image href="/home/dice.svg" x="41" y="6" width="42" height="44" />
    <circle cx="82" cy="46" r="11" fill="#12a35a" stroke="#fff" strokeWidth="3" />
    <path d="M82 41v10M77 46h10" stroke="#fff" strokeWidth="3.5" strokeLinecap="round" />
  </Scene>
);

/** The end of a board, under the shorter of the two cards. */
export function BoardEnd({ className }: { className?: string }) {
  const cells = ["#fff", "#fff", "#ffd54a", "#fff", "#fff", "#e23a2b", "#fff", "#fff", "#1f7fe0", "#fff", "#fff"];
  return (
    <svg viewBox="0 0 440 92" aria-hidden="true" className={className}>
      {cells.map((color, index) => (
        <rect key={index} x={index * 40 + 1.5} y="53.5" width="37" height="37" rx="7" fill={color} stroke="#d5cee9" strokeWidth="2" />
      ))}
      {([["yellow", 100], ["red", 220], ["blue", 340]] as const).map(([color, x]) => (
        <g key={color} transform={`translate(${x} 80) scale(.72)`}>
          <Pawn color={color} />
        </g>
      ))}
    </svg>
  );
}

export const SCENES = { Download, Allow, Arrive, Open, Share, Add };

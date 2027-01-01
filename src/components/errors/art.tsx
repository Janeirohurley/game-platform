import type { ReactNode } from "react";

/** The drawings of what goes wrong: two cans and a cut thread, a letter, a table upset. */

function Drawing({ width, height, className, children }: { width: number; height: number; className?: string; children: ReactNode }) {
  return (
    <svg viewBox={`0 0 ${width} ${height}`} fill="none" aria-hidden="true" className={className ?? "w-full"}>
      {children}
    </svg>
  );
}

/** One of the pawns of the site, standing on its point. */
const Pawn = ({ color, x, y, scale }: { color: string; x: number; y: number; scale: number }) => (
  <g transform={`translate(${x} ${y}) scale(${scale})`}>
    <image href={`/home/pawn-${color}.svg`} x="-40" y="-104" width="80" height="110" />
  </g>
);

const Can = ({ x, y, turn }: { x: number; y: number; turn: number }) => (
  <g transform={`translate(${x} ${y}) rotate(${turn})`}>
    <path d="M-19 -15H17V15H-19Z" fill="#cfc8e6" />
    <path d="M-19 4H17V15H-19Z" fill="#a9a0cb" />
    <path d="M-11 -15H9V15H-11Z" fill="#5b3fd0" />
    <path d="M-11 4H9V15H-11Z" fill="#14102b" opacity=".22" />
    <ellipse cx="17" rx="6" ry="15" fill="#e9e4f7" />
    <ellipse cx="17" rx="3.5" ry="11" fill="#b9b0d8" />
    <ellipse cx="-19" rx="6" ry="15" fill="#8a80b3" />
  </g>
);

const Thread = ({ d }: { d: string }) => (
  <path d={d} stroke="var(--thread, #fff3d6)" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
);

const Spark = ({ x, y }: { x: number; y: number }) => (
  <path
    className="motion-safe:animate-pulse"
    d={`M${x} ${y - 13}V${y - 27}M${x - 15} ${y - 8}L${x - 26} ${y - 18}M${x + 15} ${y - 8}L${x + 26} ${y - 18}`}
    stroke="#ffd54a"
    strokeWidth="5"
    strokeLinecap="round"
  />
);

/** The server does not answer. */
export const CutThread = () => (
  <Drawing width={340} height={150}>
    <Thread d="M116 54C132 58 140 78 150 92l-6 8M150 92l3 10M150 92l10 6" />
    <Thread d="M224 54C210 56 200 62 193 70l-10 0M193 70l-4 -9M193 70l-7 8" />
    <Spark x={171} y={66} />
    <Pawn color="yellow" x={58} y={143} scale={1.06} />
    <Pawn color="green" x={282} y={143} scale={1.06} />
    <Can x={96} y={52} turn={8} />
    <Can x={244} y={52} turn={172} />
  </Drawing>
);

/** No network: nobody at the other end. */
export const Alone = () => (
  <Drawing width={340} height={150}>
    <Thread d="M166 54C190 60 186 92 200 108S232 128 224 139" />
    <Pawn color="yellow" x={108} y={143} scale={1.06} />
    <Can x={146} y={52} turn={8} />
    <g transform="translate(252 50)" stroke="#fff3d6" strokeWidth="6" strokeLinecap="round">
      <path d="M-32 -12C-14 -29 14 -29 32 -12M-19 3C-8 -7 8 -7 19 3" opacity=".55" />
      <circle cy="18" r="3" fill="#fff3d6" />
    </g>
    <path d="M225 76L279 18" stroke="#ff6a58" strokeWidth="7" strokeLinecap="round" />
  </Drawing>
);

/** The list does not answer. */
export const LoneCan = () => (
  <Drawing width={150} height={84}>
    <Thread d="M78 42C98 46 92 64 106 70S130 66 136 76" />
    <Can x={52} y={42} turn={-8} />
    <path
      d="M18 26C10 36 10 50 18 60M8 18C-4 34 -4 52 8 68"
      transform="translate(6 0)"
      stroke="#ffc53d"
      strokeWidth="5"
      strokeLinecap="round"
    />
  </Drawing>
);

/** A page broke: everything fell on the table. */
export const Spill = () => (
  <Drawing width={420} height={330}>
    <ellipse cx="210" cy="262" rx="196" ry="52" fill="#1a0f45" />
    <ellipse cx="210" cy="246" rx="190" ry="48" fill="#5a2f18" />
    <ellipse cx="210" cy="234" rx="190" ry="48" fill="#a4663a" />
    <ellipse cx="210" cy="231" rx="164" ry="37" fill="#33408f" />
    <g transform="translate(118 196) rotate(-24)">
      <rect x="-36" y="-50" width="72" height="100" rx="10" fill="#fffdf7" />
      <rect x="-27" y="-41" width="54" height="82" rx="6" fill="#5b3fd0" />
      <path d="M-27 0L0 -41L27 0L0 41Z" fill="#7a5cf0" />
    </g>
    <g transform="translate(182 176) rotate(13)">
      <rect x="-36" y="-50" width="72" height="100" rx="10" fill="#fffdf7" stroke="#14102b22" />
      <path d="M0 -24c7 10 21 16 21 27 0 9-10 12-17 6 1 6 2 9 5 13H-9c3-4 4-7 5-13-7 6-17 3-17-6 0-11 14-17 21-27z" fill="#14102b" />
    </g>
    <g transform="translate(262 232) rotate(-97) scale(1.25)">
      <path fill="#e23a2b" d="M-13 30h26c2 24 8 38 20 50 2 8-10 14-33 14s-35-6-33-14c12-12 18-26 20-50z" />
      <path fill="#a82318" d="M-13 30h-0c-2 24-8 38-20 50-2 8 9 13 29 14z" />
      <circle cy="18" r="24" fill="#e23a2b" />
      <circle cx="8" cy="8" r="6" fill="#fff" opacity=".6" />
    </g>
    <g transform="translate(292 118) rotate(18)">
      <rect x="-34" y="-34" width="68" height="68" rx="15" fill="#e6e0d2" />
      <rect x="-34" y="-38" width="68" height="66" rx="15" fill="#fff" />
      <g fill="#14102b">
        <circle cx="-16" cy="-21" r="6" />
        <circle cx="16" cy="-21" r="6" />
        <circle cy="-5" r="6" />
        <circle cx="-16" cy="11" r="6" />
        <circle cx="16" cy="11" r="6" />
      </g>
    </g>
    <path d="M238 92C232 72 242 54 258 48M346 96C354 84 354 70 348 60" stroke="#ffd54a" strokeWidth="6" strokeLinecap="round" />
  </Drawing>
);

/** The letter, closed by a dice; without colours once its link is dead. */
export const Letter = ({ old }: { old?: boolean }) => (
  <Drawing width={300} height={178}>
    <g style={old ? { filter: "saturate(.25)" } : undefined}>
      <ellipse cx="150" cy="168" rx="112" ry="8" fill="#14102b" opacity=".3" />
      <g transform="rotate(-4 150 90)">
        <rect x="44" y="22" width="212" height="140" rx="16" fill="#f6b71c" />
        <path d="M46 150L128 88M254 150L172 88" stroke="#b87c00" strokeWidth="4" strokeLinecap="round" />
        <path
          d="M48 30C50 24 54 22 60 22H240C246 22 250 24 252 30L163 104C155 111 145 111 137 104Z"
          fill="#ffe08a"
          stroke="#b87c00"
          strokeWidth="4"
          strokeLinejoin="round"
        />
        <g transform="translate(150 100) rotate(9)">
          <rect x="-25" y="-25" width="50" height="50" rx="12" fill="#14102b" />
          <g fill="#fff">
            <circle cx="-11" cy="-11" r="4.5" />
            <circle cx="11" cy="-11" r="4.5" />
            <circle r="4.5" />
            <circle cx="-11" cy="11" r="4.5" />
            <circle cx="11" cy="11" r="4.5" />
          </g>
        </g>
      </g>
    </g>
    {!old && <path d="M22 66H4M26 92H-6M24 118H8" stroke="#fff3d6" strokeWidth="5" strokeLinecap="round" transform="translate(8 0)" />}
    <Pawn color="red" x={268} y={170} scale={0.72} />
  </Drawing>
);

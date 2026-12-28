const LILITA = { fontFamily: "var(--font-lilita)" };
const INK = "#14102b";

export const PAWNS = {
  green: ["#12a35a", "#0c7a42"],
  yellow: ["#f6b71c", "#c98f08"],
  red: ["#e23a2b", "#a82318"],
  blue: ["#1f7fe0", "#165fae"],
} as const;

/** 72 wide, 106 tall, standing on (0, 0). */
export function Pawn({ color }: { color: keyof typeof PAWNS }) {
  const [light, dark] = PAWNS[color];
  return (
    <g transform="translate(0 -94)">
      <ellipse cy="92" rx="36" ry="8" fill={INK} opacity=".45" />
      <path
        fill={light}
        d="M-13 30h26c2 24 8 38 20 50 2 8-10 14-33 14s-35-6-33-14c12-12 18-26 20-50z"
      />
      <path
        fill={dark}
        d="M2 30h11c2 24 8 38 20 50 2 8-9 13-29 14z"
      />
      <circle cy="18" r="24" fill={light} />
      <circle cx="-8" cy="10" r="6" fill="#fff" opacity=".6" />
    </g>
  );
}

function Box({
  x,
  y,
  color,
  name,
  art,
}: {
  x: number;
  y: number;
  color: string;
  name: string;
  art: string;
}) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d="M0 7L11 0v138L0 131z" fill={color} />
      <path d="M0 7L11 0v138L0 131z" opacity=".45" />
      <rect x="11" width="98" height="138" rx="5" fill={color} />
      <path d="M11 5q0-5 5-5h60L11 70z" fill="#fff" opacity=".16" />
      <text
        x="60"
        y="27"
        fontSize="20"
        textAnchor="middle"
        fill="#fff"
        style={LILITA}
      >
        {name}
      </text>
      <image href={art} x="21" y="42" width="78" height="78" />
    </g>
  );
}

function Boxes() {
  return (
    <svg viewBox="0 0 236 194">
      <ellipse cx="118" cy="182" rx="80" ry="9" opacity=".25" />
      <Box x={0} y={2} color="#7d2b18" name="Dames" art="/home/checkers.svg" />
      <Box x={126} y={2} color="#4d59ee" name="Tetris" art="/home/tetris.svg" />
      <Box x={62} y={46} color="#24387f" name="Ludo" art="/home/ludo.svg" />
    </svg>
  );
}

function Seats() {
  return (
    <svg viewBox="0 0 236 200">
      <g transform="translate(118 108) scale(1 .62) rotate(45)">
        <rect x="-68" y="-58" width="142" height="142" rx="6" fill="#a86f00" />
        <rect x="-71" y="-71" width="142" height="142" rx="6" fill="#fff" />
        <image href="/home/ludo.svg" x="-66" y="-66" width="132" height="132" />
      </g>
      <g transform="translate(118 62) scale(.56)">
        <Pawn color="red" />
      </g>
      <g transform="translate(26 116) scale(.62)">
        <Pawn color="green" />
      </g>
      <g transform="translate(210 116) scale(.62)">
        <Pawn color="blue" />
      </g>
      <circle
        cx="118"
        cy="170"
        r="24"
        fill="#fff"
        stroke={INK}
        strokeWidth="3.5"
        strokeDasharray="7 6"
      />
      <path d="M118 160v20M108 170h20" stroke={INK} strokeWidth="5" strokeLinecap="round" />
    </svg>
  );
}

function Approval() {
  return (
    <svg viewBox="12 0 212 190">
      <rect x="18" y="14" width="200" height="172" rx="20" fill={INK} opacity=".3" />
      <rect x="18" y="6" width="200" height="172" rx="20" fill="#fff" />
      <g transform="translate(118 88) scale(.7)">
        <Pawn color="yellow" />
      </g>
      <g fontSize="19" textAnchor="middle" style={LILITA}>
        <text x="118" y="121" fontSize="25" fill={INK}>
          Kamikazi
        </text>
        <rect x="26" y="133" width="89" height="34" rx="11" fill="#dcd7ec" />
        <text x="70.5" y="157" fill={INK}>
          Refuser
        </text>
        <rect x="121" y="133" width="89" height="34" rx="11" fill="#12a35a" />
        <text x="165.5" y="157" fill="#fff">
          Accepter
        </text>
      </g>
    </svg>
  );
}

function Dice() {
  return (
    <svg viewBox="0 0 236 180">
      <ellipse cx="112" cy="164" rx="104" ry="11" opacity=".25" />
      <image href="/home/dice.svg" x="2" y="42" width="122" height="127" />
      <g transform="translate(126 14) rotate(14 50 50)">
        <rect x="4" y="11" width="92" height="92" rx="22" fill="#cfc6b4" />
        <rect x="4" y="2" width="92" height="92" rx="22" fill="#fff" />
        {[24, 48, 72].flatMap((y) =>
          [30, 70].map((x) => (
            <circle key={`${x}-${y}`} cx={x} cy={y} r="8" fill={INK} />
          )),
        )}
      </g>
    </svg>
  );
}

export const DRAWINGS = { Boxes, Seats, Approval, Dice };

/** The pawn that stands for a player, on the table and in the games. */
export function Pawn({
  color,
  className,
}: {
  color: string;
  className?: string;
}) {
  return (
    <svg
      aria-hidden
      viewBox="-37 -7 74 108"
      className={className}
    >
      <ellipse cy="92" rx="36" ry="8" fill="#14102b" opacity=".45" />
      {/* The outline keeps dark pawns visible on the dark page. */}
      <g fill={color} stroke="#fff" strokeOpacity=".55" strokeWidth="5" paintOrder="stroke">
        <path d="M-13 30h26c2 24 8 38 20 50 2 8-10 14-33 14s-35-6-33-14c12-12 18-26 20-50z" />
        <circle cy="18" r="24" />
      </g>
      <path
        d="M2 30h11c2 24 8 38 20 50 2 8-9 13-29 14z"
        fill="#14102b"
        opacity=".28"
      />
      <circle cx="-8" cy="10" r="6" fill="#fff" opacity=".6" />
    </svg>
  );
}

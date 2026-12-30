import type { ReactNode } from "react";
import { cn } from "cn";

/** The icons of the design, drawn as delivered (dessins-game-arena/4-pieces). */
const ICONS = {
  pays: (
    <>
      <circle r="9" />
      <path d="M-9 0H9M0 -9C5 -4 5 4 0 9C-5 4 -5 -4 0 -9Z" />
    </>
  ),
  langue: <path d="M-9 -7H9V5H0L-5 9V5H-9Z" />,
  date: (
    <>
      <rect x="-8" y="-6" width="16" height="14" rx="2.5" />
      <path d="M-8 -1H8M-4 -9V-5M4 -9V-5" />
    </>
  ),
  modifier: <path d="M-8 8L-7 3L4 -8L8 -4L-3 7Z" />,
  "mot-de-passe": (
    <>
      <rect x="-7.5" y="-1" width="15" height="10" rx="2.5" />
      <path d="M-4.5 -1V-4A4.5 4.5 0 0 1 4.5 -4V-1" />
    </>
  ),
  ordinateur: (
    <>
      <rect x="-10" y="-8" width="20" height="13" rx="2.5" />
      <path d="M-5 9H5M0 5V9" />
    </>
  ),
  telephone: (
    <>
      <rect x="-5.5" y="-10" width="11" height="20" rx="2.5" />
      <path d="M-1.5 6.5H1.5" />
    </>
  ),
  visibilite: (
    <>
      <path d="M-10 0C-5 -8 5 -8 10 0C5 8 -5 8 -10 0Z" />
      <circle r="3" />
    </>
  ),
  valide: <path d="M-7 0L-2 5L7 -5" />,
  ouvrir: <path d="M-5 -2.5L0 2.5L5 -2.5" />,
  enlever: <path d="M-6 -6L6 6M6 -6L-6 6" />,
  suivant: <path d="M-3 -6L3 0L-3 6" />,
  lien: (
    <path d="M-2 3L4 -3M-1 -5L2 -8C6 -11 11 -6 8 -2L5 1M1 5L-2 8C-6 11 -11 6 -8 2L-5 -1" />
  ),
  partager: (
    <>
      <circle cx="-6" r="3" />
      <circle cx="6" cy="-6" r="3" />
      <circle cx="6" cy="6" r="3" />
      <path d="M-3.5 -1.3L3.5 -4.7M-3.5 1.3L3.5 4.7" />
    </>
  ),
  cadeau: (
    <>
      <rect x="-9" y="-3" width="18" height="12" rx="2" />
      <path d="M0 -3V9M-9 2H9M0 -3C-7 -3 -6 -10 0 -4C6 -10 7 -3 0 -3" />
    </>
  ),
} satisfies Record<string, ReactNode>;

export function PieceIcon({
  name,
  className,
}: {
  name: keyof typeof ICONS;
  className?: string;
}) {
  return (
    <svg
      viewBox="-12 -12 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={cn("size-6 shrink-0", className)}
    >
      {ICONS[name]}
    </svg>
  );
}

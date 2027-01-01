import type { ReactNode } from "react";
import { cn } from "cn";

/** The icons of the design, drawn as delivered (dessins-admin-game-arena/2-pieces). */
const ICONS = {
  dashboard: (
    <>
      <rect x="-8" y="-8" width="6.5" height="6.5" rx="1.5" />
      <rect x="1.5" y="-8" width="6.5" height="6.5" rx="1.5" />
      <rect x="-8" y="1.5" width="6.5" height="6.5" rx="1.5" />
      <rect x="1.5" y="1.5" width="6.5" height="6.5" rx="1.5" />
    </>
  ),
  users: (
    <>
      <circle cx="-3" cy="-4" r="3.5" />
      <path d="M-10 7C-9 0 3 0 4 7M4 -7C8 -7 8 -1 4 -1M7 2C9 3 10 5 10 7" />
    </>
  ),
  player: (
    <>
      <circle cy="-4" r="4" />
      <path d="M-8 9C-7 1 7 1 8 9" />
    </>
  ),
  robot: (
    <>
      <rect x="-8" y="-4" width="16" height="12" rx="3" />
      <path d="M0 -4V-9M-3 1V3M3 1V3" />
    </>
  ),
  games: (
    <>
      <rect x="-10" y="-6" width="20" height="12" rx="6" />
      <path d="M-6 0H-2M-4 -2V2M4 -1V-1M6 2V2" />
    </>
  ),
  matches: <path d="M-8 8L8 -8M-8 -8L8 8M-8 3L-3 8M8 3L3 8" />,
  live: (
    <>
      <circle r="2.2" />
      <path d="M-5 -5C-8 -2 -8 2 -5 5M5 -5C8 -2 8 2 5 5" />
    </>
  ),
  withdrawals: (
    <>
      <rect x="-10" y="-6" width="20" height="12" rx="2" />
      <circle r="2.6" />
    </>
  ),
  deposits: <path d="M0 -9V3M-5 -2L0 3L5 -2M-9 3V8H9V3" />,
  agents: <path d="M-9 -2L-7 -8H7L9 -2M-9 -2A3 3 0 0 0 -3 -2A3 3 0 0 0 3 -2A3 3 0 0 0 9 -2M-7 2V9H7V2M-2 9V4H2V9" />,
  points: (
    <>
      <rect x="-9" y="-6" width="18" height="14" rx="3" />
      <path d="M-9 -2H9M4 3H5" />
    </>
  ),
  rates: (
    <>
      <path d="M-8 -8H1L9 0L1 8L-8 -1Z" />
      <circle cx="-4" cy="-4" r="1" />
    </>
  ),
  movements: <path d="M-8 -4H8L4 -8M8 4H-8L-4 8" />,
  siteAccount: <path d="M-9 -3L0 -9L9 -3ZM-6 1V5M0 1V5M6 1V5M-9 9H9" />,
  statistics: <path d="M-7 8V1M0 8V-8M7 8V-2" strokeWidth="3.2" />,
  journal: <path d="M-7 -9H7V9H-7ZM-3 -4H3M-3 0H3M-3 4H1" />,
  site: (
    <>
      <path d="M-10 0C-5 -8 5 -8 10 0C5 8 -5 8 -10 0Z" />
      <circle r="3" />
    </>
  ),
  signOut: <path d="M-3 -9H-8V9H-3M-2 0H9M5 -4L9 0L5 4" />,
  signOutAll: <path d="M-7 9V-9H7V9M-10 9H10M3 0V1" />,
  makeAdmin: (
    <>
      <circle cx="-4" cy="0" r="4.5" />
      <path d="M0.5 0H9V4M5 0V3" />
    </>
  ),
  menu: <path d="M-9 -6H9M-9 0H9M-9 6H9" />,
  more: <path d="M0 -6V-6M0 0V0M0 6V6" strokeWidth="4" />,
  search: (
    <>
      <circle cx="-1.5" cy="-1.5" r="6.5" />
      <path d="M3.5 3.5L9 9" />
    </>
  ),
  download: <path d="M0 -9V4M-5 -1L0 4L5 -1M-8 9H8" />,
  add: <path d="M-7 0H7M0 -7V7" />,
  close: <path d="M-6 -6L6 6M6 -6L-6 6" />,
  done: <path d="M-7 0L-2 5L7 -5" />,
  warning: <path d="M0 -8L9 8H-9ZM0 -2V2M0 5V5" />,
  previous: <path d="M3 -6L-3 0L3 6" />,
  next: <path d="M-3 -6L3 0L-3 6" />,
  open: <path d="M-5 -2.5L0 2.5L5 -2.5" />,
  up: <path d="M0 8V-8M-6 -2L0 -8L6 -2" />,
  down: <path d="M0 -8V8M-6 2L0 8L6 2" />,
  back: <path d="M8 0a8 8 0 1 1-2.500 -5.800L8 -3.500M8 -8V-3.500H3.500" />,
  gift: <path d="M-8 -1H8V8H-8ZM-9 -5H9V-1H-9ZM0 -5V8M0 -5C-5 -5 -5 -9 -2.500 -9S0 -5 0 -5S0 -9 2.500 -9S5 -5 0 -5" />,
  lock: (
    <>
      <rect x="-7" y="-1" width="14" height="10" rx="2.500" />
      <path d="M-4 -1V-5a4 4 0 0 1 8 0V-1" />
    </>
  ),
  ban: (
    <>
      <circle r="8.500" />
      <path d="M-6 -6L6 6" />
    </>
  ),
  note: <path d="M-8 8L-7 3L4 -8L8 -4L-3 7Z" />,
  clock: (
    <>
      <circle r="8.500" />
      <path d="M0 -5V0L4 3" />
    </>
  ),
  erase: <path d="M-8 -5H8M-3 -5V-8H3V-5M-6 -5L-5 9H5L6 -5M-1.500 -1V5M1.500 -1V5" />,
  alert: (
    <>
      <circle r="9" />
      <path d="M0 -4.500V1M0 4.500V4.500" />
    </>
  ),
  info: (
    <>
      <circle r="8.500" />
      <path d="M0 -1V4M0 -4.500V-4.500" />
    </>
  ),
  mail: (
    <>
      <rect x="-9" y="-7" width="18" height="14" rx="2.500" />
      <path d="M-8 -5L0 1.500L8 -5" />
    </>
  ),
  phone: (
    <>
      <rect x="-5.500" y="-9.500" width="11" height="19" rx="2.500" />
      <path d="M-1 6H1" />
    </>
  ),
  chat: <path d="M-9 -7H9V5H-2L-7 9V5H-9ZM-4 -1V-1M0 -1V-1M4 -1V-1" />,
  voice: (
    <>
      <rect x="-3.500" y="-10" width="7" height="12" rx="3.500" />
      <path d="M-7 -1a7 7 0 0 0 14 0M0 6V10" />
    </>
  ),
  video: (
    <>
      <rect x="-10" y="-6" width="13" height="12" rx="3" />
      <path d="M3 -1.500L10 -5V5L3 1.500Z" />
    </>
  ),
} satisfies Record<string, ReactNode>;

export type AdminIconName = keyof typeof ICONS;

export function AdminIcon({ name, className }: { name: AdminIconName; className?: string }) {
  return (
    <svg
      viewBox="-12 -12 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={cn("size-5 shrink-0", className)}
    >
      {ICONS[name]}
    </svg>
  );
}

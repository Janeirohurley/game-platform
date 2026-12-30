import type { PointReason } from "./engine/types";

/** Racket colours: near side, far side. */
export const RALLY_COLORS = ["#d9553a", "#23865e"] as const;

/** The engine and the server speak English; players read this. */
export const POINT_REASONS: Record<string, string> = {
  "Into the net": "dans le filet",
  "Service fault": "service raté",
  "Wrong-side bounce": "rebond du mauvais côté",
  "Double bounce": "deux rebonds",
  "Out of play": "balle dehors",
  "Shot went long": "balle trop longue",
  "Clean winner": "coup gagnant",
} satisfies Record<PointReason, string>;

export const paddleImage = (side: "near" | "far") =>
  `/rally/raquette-${side === "near" ? "rouge" : "verte"}.webp`;

/** The reason of a point, alone on its line. */
export function pointReason(reason: string): string {
  const text = POINT_REASONS[reason] ?? reason;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** It falls with the confetti. */
export const BALL = ["/rally/balle.webp"];

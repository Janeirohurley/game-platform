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

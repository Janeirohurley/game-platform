import type { Color, GameOutcome } from "./engine/types";

export const SIDES: Record<Color, { name: string; color: string }> = {
  white: { name: "Blancs", color: "#f3ead6" },
  black: { name: "Noirs", color: "#3a3350" },
};

export const INVALID_HINT =
  "Coup impossible : tu dois prendre, et le plus de pièces possible.";

/** Ends decided by the room and not by the board. */
export const ROOM_REASONS: Record<string, string> = {
  timeout: "Temps écoulé.",
  forfeit: "L’adversaire a quitté la partie.",
};

/** The end card. `names` are the players online, the sides on one screen. */
export function outcomeText(
  outcome: GameOutcome,
  names: Record<Color, string>,
): { title: string; text: string } | null {
  if (outcome.kind === "playing") return null;
  if (outcome.kind === "draw") {
    return {
      title: "Partie nulle",
      text: "50 demi-coups sans prise ni promotion.",
    };
  }
  const plural = names[outcome.winner] === SIDES[outcome.winner].name;
  return {
    title: plural
      ? `Les ${names[outcome.winner]} gagnent !`
      : `${names[outcome.winner]} gagne !`,
    text:
      outcome.reason === "captured-all"
        ? "Toutes les pièces adverses sont prises."
        : "L’adversaire ne peut plus bouger.",
  };
}

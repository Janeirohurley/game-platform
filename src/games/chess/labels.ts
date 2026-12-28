import { pieceGlyph } from "./local/piece-glyphs";
import type { ChessColor } from "./types";

export const SIDES: Record<ChessColor, { name: string; color: string }> = {
  w: { name: "Blancs", color: "#f3ead6" },
  b: { name: "Noirs", color: "#3a3350" },
};

export const END_REASONS: Record<string, string> = {
  checkmate: "Échec et mat.",
  timeout: "Temps écoulé.",
  forfeit: "L’adversaire a quitté la partie.",
  stalemate: "Pat : le roi n’est pas en échec, mais aucun coup n’est possible.",
  "fifty-move": "50 coups sans prise ni pion joué.",
  threefold: "La même position est revenue trois fois.",
  "insufficient-material": "Il ne reste pas assez de pièces pour mater.",
  draw: "La partie se termine par un match nul.",
};

/** The pieces a side has taken: "♟×3 ♞". */
export function takenPieces(side: ChessColor, taken: readonly string[]): string {
  const counts = new Map<string, number>();
  for (const type of taken) counts.set(type, (counts.get(type) ?? 0) + 1);
  return [...counts]
    .map(([type, count]) => {
      const glyph = pieceGlyph(side === "w" ? "b" : "w", type);
      return count > 1 ? `${glyph}×${count}` : glyph;
    })
    .join(" ");
}

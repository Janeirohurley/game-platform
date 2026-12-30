import type { ChessColor, ChessMoveRecord, ChessPromotionPiece, ChessSnapshot } from "./types";
import type { ChessView } from "./chess-match";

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

const PIECES: Record<string, { name: string; she?: boolean }> = {
  p: { name: "pion" },
  n: { name: "cavalier" },
  b: { name: "fou" },
  r: { name: "tour", she: true },
  q: { name: "dame", she: true },
  k: { name: "roi" },
};

export const PROMOTION_CHOICES: { piece: ChessPromotionPiece; label: string }[] = [
  { piece: "q", label: "Dame" },
  { piece: "r", label: "Tour" },
  { piece: "b", label: "Fou" },
  { piece: "n", label: "Cavalier" },
];

export const pieceImage = (color: ChessColor, type: string) =>
  `/chess/dessus/dessus-${color}${type}.webp`;
export const smallImage = (color: ChessColor, type: string) =>
  `/chess/dessus/petit-${color}${type}.webp`;

export const otherSide = (side: ChessColor): ChessColor => (side === "w" ? "b" : "w");

/** « tour blanche ». */
export function pieceName(color: ChessColor, type: string): string {
  const { name, she } = PIECES[type];
  return `${name} ${color === "w" ? (she ? "blanche" : "blanc") : she ? "noire" : "noir"}`;
}

/** « Nf3 » says nothing to a beginner: « cavalier en f3 ». */
export function tellMove({ san, to, captured, promotion }: ChessMoveRecord): string {
  if (san.startsWith("O-O-O")) return "grand roque";
  if (san.startsWith("O-O")) return "petit roque";
  if (promotion) return `pion devenu ${PIECES[promotion].name}`;
  const type = /^[NBRQK]/.test(san) ? san[0].toLowerCase() : "p";
  return `${PIECES[type].name}${captured ? " prend" : ""} en ${to}`;
}

const WORTH: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9 };

/** What a side has taken, the small ones first, and how far it is ahead. */
export function takenBy(side: ChessColor, { capturedBy }: ChessSnapshot) {
  const sum = (types: string[]) => types.reduce((total, type) => total + WORTH[type], 0);
  return {
    types: [...capturedBy[side]].sort((a, b) => WORTH[a] - WORTH[b]),
    names: capturedBy[side].map((type) => PIECES[type].name).join(", "),
    ahead: Math.max(0, sum(capturedBy[side]) - sum(capturedBy[otherSide(side)])),
  };
}

/** What the card of the side to play says. */
export function turnMessage(
  { snapshot, pieces, selected, targets, refused }: ChessView,
  {
    who,
    name,
    rival,
    waitText = "C’est bientôt à toi",
  }: {
    /** Who has to play: the reader, someone else, one of two on this device. */
    who: "mine" | "theirs" | "shared" | "watched";
    /** Who has to play, and who has just played. */
    name: string;
    rival: string;
    waitText?: string;
  },
): { name?: string; title: string; text: string; refused?: boolean } {
  const { turn, inCheck, lastMove } = snapshot;
  const typeAt = (square: string) =>
    PIECES[pieces.find((piece) => piece.square === square)?.type ?? "p"];

  if (who === "theirs") {
    return {
      name,
      title: "réfléchit",
      text: inCheck ? "Son roi est en échec" : waitText,
    };
  }
  if (refused) {
    if (inCheck) {
      return { title: "Coup impossible", text: "Ton roi est en échec", refused: true };
    }
    const { name, she } = typeAt(refused);
    return {
      title: `${she ? "Cette" : "Ce"} ${name} est bloqué${she ? "e" : ""}`,
      text: "Choisis une autre pièce",
      refused: true,
    };
  }
  if (selected) {
    const { name, she } = typeAt(selected);
    return {
      title: `Où va ${she ? "ta" : "ton"} ${name} ?`,
      text: targets.some(({ takes }) => takes)
        ? "Vert : tu avances, rouge : tu prends"
        : "Touche un rond vert",
    };
  }
  const said = lastMove && `${rival} : ${tellMove(lastMove)}`;
  const side = `Aux ${SIDES[turn].name.toLowerCase()} de jouer`;
  if (inCheck) {
    return { title: "Échec !", text: who === "watched" ? side : "Protège ton roi" };
  }
  return {
    title: who === "mine" ? "À toi de jouer" : side,
    text: said ?? "Choisis une pièce",
  };
}

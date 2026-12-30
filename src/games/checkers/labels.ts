import { ofName } from "@/lib/games/paid";

import type { Color } from "./engine/types";

/** « Rouges » on the screen; the engine and the server say `black`. */
export const SIDES: Record<Color, { name: string; color: string }> = {
  white: { name: "Blancs", color: "#f3ead6" },
  black: { name: "Rouges", color: "#e3261f" },
};

const some = (count: number, word: string) =>
  `${count} ${word}${count > 1 ? "s" : ""}`;

/** « 7 pions, 1 dame ». */
export function piecesText(men: number, kings: number): string {
  return kings > 0
    ? `${some(men, "pion")}, ${some(kings, "dame")}`
    : some(men, "pion");
}

export interface TurnFacts {
  /** The side whose label carries the message. */
  side: Color;
  /** « shared »: both play here. « mine » or « theirs » online. */
  who: "shared" | "mine" | "theirs";
  name: string;
  /** The reader does not play at all. */
  watching?: boolean;
  /** This side just made a king. */
  crowned?: boolean;
  sent?: boolean;
  /** Pieces the turn must capture, and by how many pieces it can be done. */
  mustTake: number;
  origins: number;
  chosen: boolean;
  /** Jumps already chosen, and the number of moves still possible. */
  jumps: number;
  choices: number;
  refused: boolean;
  /** Plies left before the draw. */
  pliesLeft: number;
}

/** From here on, the coming draw is announced. */
const DRAW_WARNING = 10;

export function turnMessage(facts: TurnFacts): {
  /** Said before the title, and shortened first when there is no room. */
  name?: string;
  title: string;
  text: string;
  refused?: boolean;
} {
  const { who, name, mustTake, jumps, choices, pliesLeft } = facts;
  const draw =
    pliesLeft <= DRAW_WARNING
      ? `Partie nulle dans ${some(pliesLeft, "coup")}`
      : null;

  if (facts.crowned) {
    const text = "Elle avance et recule d’une case";
    return who === "theirs"
      ? { name, title: "a une dame", text }
      : { title: "Une dame !", text };
  }
  if (who === "theirs") {
    return {
      name,
      title: "réfléchit",
      text: draw ?? (facts.watching ? "C’est son tour" : "C’est bientôt à toi"),
    };
  }
  if (facts.sent) return { title: "Bien reçu", text: "Ton coup part" };
  if (facts.refused) {
    return {
      title: "Coup impossible",
      text:
        jumps > 0
          ? "Touche un rond jaune"
          : mustTake === 0
            ? "Choisis un pion entouré"
            : facts.origins > 1
              ? "Un pion entouré doit prendre"
              : "Le pion entouré doit prendre",
      refused: true,
    };
  }
  if (jumps > 0) {
    return {
      title: "Continue !",
      text: `Encore ${some(mustTake - jumps, "pion")} à prendre`,
    };
  }
  if (facts.chosen) {
    if (mustTake === 0) {
      return { title: "Où va ton pion ?", text: "Touche un point jaune" };
    }
    return {
      title: mustTake > 1 ? `Prends ${mustTake} pions` : "Prends le pion",
      text:
        choices > 1
          ? "Touche un rond jaune"
          : mustTake > 1
            ? "Suis les numéros"
            : "Saute par-dessus",
    };
  }
  return {
    title:
      who === "mine"
        ? "À toi de jouer"
        : `Aux ${SIDES[facts.side].name.toLowerCase()} de jouer`,
    text: draw ?? (mustTake > 0 ? "Tu dois prendre" : "Choisis un pion"),
  };
}

/** Why a match ended, in the words of the server. */
export type EndReason =
  | "captured-all"
  | "no-moves"
  | "timeout"
  | "forfeit"
  | "idle-plies";

export interface CheckersEnd {
  /** Null for a draw. */
  winner: Color | null;
  reason: EndReason;
}

/** The end card. Without `names` both sides played on this device. */
export function endText(
  { winner, reason }: CheckersEnd,
  names?: Record<Color, string>,
  viewer: Color | null = null,
): { title: string; text: string } {
  if (!winner) {
    return {
      title: "Partie nulle",
      text: "50 coups sans prise ni dame.",
    };
  }
  const loser: Color = winner === "white" ? "black" : "white";
  const lost = viewer === loser;
  const title = !names
    ? `Les ${SIDES[winner].name.toLowerCase()} gagnent !`
    : viewer === winner
      ? "Bien joué !"
      : `${names[winner]} gagne`;

  if (reason === "timeout") {
    return {
      title,
      text: lost
        ? "Ton temps est fini."
        : `Le temps ${ofName(names?.[loser] ?? "l’adversaire")} est fini.`,
    };
  }
  if (reason === "forfeit") {
    return {
      title,
      text: lost
        ? "Tu as quitté la partie."
        : `${names?.[loser] ?? "L’adversaire"} a quitté la partie.`,
    };
  }
  const who = !names
    ? `Les ${SIDES[loser].name.toLowerCase()} n’ont`
    : lost
      ? "Tu n’as"
      : `${names[loser]} n’a`;
  return {
    title,
    text: `${who} plus ${reason === "no-moves" ? "de coup possible" : "de pion"}.`,
  };
}

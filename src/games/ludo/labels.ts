import type { FramePlayer } from "@/components/game-frame/game-frame";
import { ofName } from "@/lib/games/paid";

import type { LudoColor } from "./data/track";

/** Who plays, for the reader: « shared » when several people hold this device. */
export type Who = "mine" | "shared" | "theirs";

const COLOR_NAMES: Record<LudoColor, string> = {
  yellow: "jaune",
  red: "rouge",
  blue: "bleu",
  green: "vert",
  orange: "orange",
  purple: "violet",
  pink: "rose",
  turquoise: "turquoise",
};

export const pawnImage = (color: LudoColor) =>
  `/ludo/pion-${COLOR_NAMES[color]}.webp`;

/** Whose pawn is taken: by name online, by colour on one device. */
export interface Victim {
  mine: boolean;
  /** Undefined on one device, where names are colours or « Toi ». */
  name?: string;
  color: LudoColor;
}

/** What the last move did; it stays written until the next roll. */
export interface MoveNews {
  victims: Victim[];
  finished: boolean;
  six: boolean;
}

export interface TurnFacts {
  who: Who;
  name: string;
  color: LudoColor;
  /** The reader does not play, or not any more. */
  watching: boolean;
  rolling: boolean;
  dice: number | null;
  /** Pawns to choose from. */
  choices: number;
  /** Nothing can be played with this roll. */
  nothing: boolean;
  /** The server plays the only move by itself. */
  forced: boolean;
  /** The move of this roll is being shown. */
  moving: boolean;
  /** That pawn comes out of its base. */
  leaving: boolean;
  news: MoveNews | null;
}

export const pawnOf = ({ name, color }: Victim) =>
  name ? `Le pion ${ofName(name)}` : `Le pion ${COLOR_NAMES[color]}`;

export function turnMessage(facts: TurnFacts): NonNullable<FramePlayer["message"]> {
  const { who, name, dice, news } = facts;
  const theirs = who === "theirs";
  const soon = facts.watching ? "C’est son tour" : "C’est bientôt à toi";

  if (facts.rolling) {
    return theirs
      ? { name, title: "lance le dé", text: soon }
      : { title: "Le dé roule", text: "Croise les doigts" };
  }

  if (dice !== null) {
    const text = facts.nothing
      ? "Aucun pion ne peut bouger"
      : facts.forced
        ? "Un seul coup : il se joue seul"
        : theirs
          ? soon
          : facts.moving
            ? facts.leaving
              ? "Ton pion sort"
              : "Ton pion avance"
            : facts.choices > 1
              ? "Choisis un pion"
              : "Joue ce pion";
    return theirs
      ? { name, title: `a fait ${dice}`, text }
      : { title: `Tu as fait ${dice}`, text };
  }

  if (news && news.victims.length > 0) {
    const [first, ...others] = news.victims;
    if (theirs) {
      return news.victims.some(({ mine }) => mine)
        ? { name, title: "a pris ton pion", text: "Il repart de ta base" }
        : { name, title: "prend un pion", text: `${pawnOf(first)} repart` };
    }
    return {
      title: "Bien joué !",
      text:
        others.length > 0
          ? `${news.victims.length} pions repartent. Rejoue`
          : `${pawnOf(first)} repart. Rejoue`,
    };
  }
  if (news?.finished) {
    return theirs
      ? { name, title: "a un pion arrivé", text: "Encore un lancer" }
      : { title: "Un pion arrivé !", text: "Tu rejoues" };
  }
  if (theirs) return { name, title: "joue", text: soon };
  if (news?.six) return { title: "Rejoue !", text: "Un 6 donne un autre tour" };
  return {
    title:
      who === "mine"
        ? "À toi de jouer"
        : facts.color === "orange"
          ? "À l’orange de jouer"
          : `Au ${COLOR_NAMES[facts.color]} de jouer`,
    text: "Lance le dé",
  };
}

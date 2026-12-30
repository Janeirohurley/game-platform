import { LEVELS, type Level } from "./computer";
import {
  bestTurns,
  isFront,
  otherSide,
  total,
  USUAL_RULES,
  type MatchEnd,
  type RoundEnd,
  type Rules,
  type Side,
} from "./engine";
import type { View } from "./table";

export const pebbles = (count: number) => `${count} caillou${count > 1 ? "x" : ""}`;
const turns = (count: number) => `${count} tour${count > 1 ? "s" : ""}`;

/** `you`: the side of the one at this screen, null when they share it or watch. */
export interface Names {
  names: readonly [string, string];
  you: Side | null;
}

/** What is written on the card of the one who plays. */
export function turnMessage(
  view: View,
  side: Side,
  { names, you }: Names,
  /** What is said under « … réfléchit ». */
  waiting: string,
): { title: string; text: string; name?: string; refused?: boolean } {
  const { note, choice, last, round } = view;
  const mine = side === you;
  const name = names[side];
  /** « Tu prends », « Aline prend »: a long name gives way. */
  const does = (ours: string, theirs: string) =>
    mine ? { title: `Tu ${ours}` } : { name, title: theirs };

  switch (note?.type) {
    case "starts":
      return {
        ...does("commences", "commence"),
        text: note.drawn ? "Tirage au sort" : "Chacun son tour de commencer",
      };
    case "refused":
      return note.lone
        ? { title: "Un caillou seul", text: "Il ne se joue pas à cette table", refused: true }
        : { title: "Ce trou est vide", text: "Choisis un autre trou", refused: true };
    case "sow":
      return {
        ...does("sèmes", "sème"),
        text: pebbles(note.count),
      };
    case "relay":
      return {
        title: note.rank > 1 ? `Relais ${note.rank}` : "Relais",
        text: `${mine ? "Tu repars" : "Ça repart"} avec ${pebbles(note.count)}`,
      };
    case "capture":
      return {
        ...does(`prends ${note.count}`, `prend ${note.count}`),
        text:
          note.sum > note.count
            ? `${pebbles(note.sum)} dans ce tour`
            : "On les resème depuis le départ",
      };
  }

  const before =
    last && last.side !== side
      ? `${names[last.side]} : ${last.captured ? `${pebbles(last.captured)} de pris` : "pas de prise"}`
      : null;
  if (choice !== null && round) {
    return { title: pebbles(round.board[side][choice]), text: "Touche encore pour semer" };
  }
  if (mine) return { title: "À toi de jouer", text: before ?? "Choisis un trou" };
  if (view.open) return { title: `À ${name}`, text: before ?? "Choisis un trou" };
  return { name, title: "réfléchit", text: waiting };
}

export function prepMessage({ hand, touched }: View): { title: string; text: string } {
  if (hand) return { title: `${pebbles(hand.ids.length)} en main`, text: "Touche un trou pour poser" };
  return {
    title: "Range tes cailloux",
    text: touched ? "Prends, pose, change" : "Touche un trou pour prendre",
  };
}

export const countOf = ({ pebbles: all, hand }: View, side: Side) =>
  total(all[side].map(({ length }) => length)) + (hand?.side === side ? hand.ids.length : 0);

/** « devant, trou 3 : 5 cailloux » */
export function pitLabel(view: View, side: Side, pit: number, { names, you }: Names): string {
  const front = isFront(pit);
  const hidden = side === view.near ? view.lids.near : view.lids.far;
  const owner = side === you || (view.phase === "prep" && side === view.near) ? "" : `${names[side]}, `;
  return `${owner}${front ? "devant" : "derrière"}, trou ${front ? 16 - pit : pit + 1} : ${
    hidden ? "caché" : pebbles(view.pebbles[side][pit].length)
  }`;
}

/** Why the round is over. */
export function roundReason({ winner, reason }: RoundEnd, { names, you }: Names): string {
  if (reason === "no-capture") {
    if (winner < 0) return "30 tours sans prise, et autant de cailloux.";
    const who = winner === you ? "tu as" : `${names[winner as Side]} a`;
    return `30 tours sans prise : ${who} le plus de cailloux.`;
  }
  const loser = otherSide(winner as Side);
  const mine = loser === you;
  if (reason === "empty") return `${mine ? "Tu n’as" : `${names[loser]} n’a`} plus de cailloux.`;
  if (reason === "blocked") return `${mine ? "Tu ne peux" : `${names[loser]} ne peut`} plus jouer.`;
  return mine ? "Ton temps est fini." : `Le temps est fini pour ${names[loser]}.`;
}

/** The title and the text of the end of a round, then of the match. */
export function endTexts(
  { ends, match }: { ends: readonly RoundEnd[]; match: MatchEnd | null },
  who: Names,
): { title: string; text: string } {
  const end = ends[ends.length - 1];
  const { names, you } = who;
  if (!match) {
    const { winner } = end;
    return {
      title:
        winner < 0
          ? "Manche nulle"
          : winner === you
            ? "Manche gagnée !"
            : you === null
              ? `Manche pour ${names[winner as Side]}`
              : "Manche perdue",
      text: `${roundReason(end, who)} ${turns(end.turns)} joué${end.turns > 1 ? "s" : ""}.`,
    };
  }
  const { winner, reason } = match;
  const title = winner < 0 ? "Égalité" : winner === you ? "Bien joué !" : `${names[winner as Side]} gagne`;
  if (reason === "even") {
    return {
      title,
      text: ends.some((round) => round.winner >= 0)
        ? "Une manche chacun, en autant de tours."
        : "Personne n’a gagné de manche.",
    };
  }
  if (reason === "faster") {
    const side = winner as Side;
    return {
      title,
      text: `Une manche chacun. ${
        side === you ? "Tu as gagné la tienne" : `${names[side]} a gagné la sienne`
      } plus vite : ${turns(bestTurns(ends, side))} contre ${bestTurns(ends, otherSide(side))}.`,
    };
  }
  return { title, text: roundReason(end, who) };
}

/* The rules of the table ------------------------------------------------------ */

const CHOSEN = {
  prep: { libre: "Libre et cachée", quatre: "4 par trou" },
  prise: { un: "Un trou plein suffit", deux: "Les deux trous pleins" },
  seul: { joue: "Se joue", non: "Ne se joue pas" },
} as const;

/** What the one who joins reads. `changed`: not as usual. */
export function rulesList(rules: Rules): { label: string; value: string; changed: boolean }[] {
  const line = (label: string, key: keyof Rules, value: string) => ({
    label,
    value,
    changed: rules[key] !== USUAL_RULES[key],
  });
  return [
    line("Préparation", "prep", CHOSEN.prep[rules.prep]),
    ...(rules.prep === "libre" ? [line("Temps pour préparer", "temps", `${rules.temps} secondes`)] : []),
    line("Pour prendre", "prise", CHOSEN.prise[rules.prise]),
    line("Un caillou seul", "seul", CHOSEN.seul[rules.seul]),
    line("Manches", "manches", String(rules.manches)),
  ];
}

export const levelText = (level: Level) => `Niveau ${LEVELS[level]}`;


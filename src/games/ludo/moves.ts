import type { Player } from "./types/game";
import { getTrack } from "./utils/positionUtils";
import { legalMoves, resolveCaptures, type ResolvedMove } from "./utils/rules";

/** A pawn that may play, with what it would do. */
export interface Choice {
  move: ResolvedMove;
  /** Its number on the board, from 1. */
  number: number;
  /** The players who would lose a pawn. */
  victims: Player[];
  /** One word, on the button. */
  label: "Arriver" | "Prendre" | "Sortir" | "Couloir" | "À l’abri" | "Avancer";
}

/** What the current player can do. The rules are those of `utils/rules.ts`. */
export function choicesOf(
  players: readonly Player[],
  current: Player,
  dice: number,
  playerCount: number,
): Choice[] {
  const pieces = (player: Player) =>
    player.pieces.map(({ position }, index) => ({ index, position }));

  return legalMoves(playerCount, current.color, pieces(current), dice).map(
    (move) => {
      const victims = players.filter((player) =>
        resolveCaptures(playerCount, current.color, move.toPosition, [
          { color: player.color, pieces: pieces(player) },
        ]).length > 0,
      );
      return {
        move,
        number: move.pieceIndex + 1,
        victims,
        label: move.finishes
          ? "Arriver"
          : victims.length > 0
            ? "Prendre"
            : move.releaseFromBase
              ? "Sortir"
              : move.entersHome
                ? "Couloir"
                : move.safe
                  ? "À l’abri"
                  : "Avancer",
      };
    },
  );
}

/** The same choice in full, for a screen reader. */
export function describe({ move, label, victims }: Choice, playerCount: number): string {
  if (victims.length > 0) {
    return `Prendre ${victims.map(({ name }) => name).join(" et ")}`;
  }
  if (move.entersHome) {
    const { homeColumnStart } = getTrack(playerCount);
    return `Couloir, case ${move.toPosition - homeColumnStart + 1} sur 6`;
  }
  return move.finishes || move.releaseFromBase
    ? label
    : `${label}, case ${move.toPosition + 1}`;
}


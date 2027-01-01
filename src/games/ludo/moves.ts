import { ofName } from "@/lib/games/paid";

import type { LudoVariant } from "./data/track";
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
  /** Whose jail the pawn comes out of. */
  jailer?: Player;
  /** The screen says where it lands and whom it takes. Not for points: seeing it is the game. */
  told: boolean;
  /** One word, on the button. */
  label: "Arriver" | "Prendre" | "Récupérer" | "Sortir" | "Couloir" | "À l’abri" | "Avancer";
}

/** What the current player can do. The rules are those of `utils/rules.ts`. */
export function choicesOf(
  players: readonly Player[],
  current: Player,
  dice: number,
  playerCount: number,
  variant?: LudoVariant,
  told = true,
): Choice[] {
  const pieces = (player: Player) =>
    player.pieces.map(({ position, jailedBy }, index) => ({ index, position, jailedBy }));
  const seated = players.map((player) => ({ color: player.color, pieces: pieces(player) }));

  return legalMoves(playerCount, current.color, pieces(current), dice, seated, variant).map(
    (move) => {
      const victims = players.filter((_, seat) =>
        told && resolveCaptures(playerCount, current.color, move.toPosition, [seated[seat]], variant)
          .length > 0,
      );
      return {
        move,
        number: move.pieceIndex + 1,
        victims,
        told,
        jailer: move.recovers
          ? players.find(({ color }) => color === current.pieces[move.pieceIndex].jailedBy)
          : undefined,
        label: move.recovers
          ? "Récupérer"
          : !told
          ? move.releaseFromBase ? "Sortir" : "Avancer"
          : move.finishes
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
export function describe({ move, label, victims, jailer, told }: Choice, playerCount: number): string {
  if (victims.length > 0) {
    return `Prendre ${victims.map(({ name }) => name).join(" et ")}`;
  }
  if (move.recovers) return `${label}, cachot ${jailer ? ofName(jailer.name) : ""}`;
  if (!told) return label;
  if (move.entersHome) {
    const { homeColumnStart } = getTrack(playerCount);
    return `Couloir, case ${move.toPosition - homeColumnStart + 1} sur 6`;
  }
  return move.finishes || move.releaseFromBase
    ? label
    : `${label}, case ${move.toPosition + 1}`;
}


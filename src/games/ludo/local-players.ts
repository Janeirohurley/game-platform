import type { Launch } from "@/lib/games/setup";

import { BOT_DIFFICULTY_LABELS, type BotDifficulty } from "./bot/types";
import { COLOR_LABELS } from "./data/boardTheme";
import { LUDO_PALETTE } from "./data/track";
import type { Player } from "./types/game";

/**
 * Les joueurs d'une partie locale.
 *
 * La couleur N'EST PAS choisie : elle est imposée par le rang du joueur. La
 * géométrie de la piste attribue les départs à des sièges numérotés dans
 * l'ordre de jeu, donc une autre couleur donnerait au joueur le chemin et la
 * zone d'attente de quelqu'un d'autre.
 */
export function playersFromLaunch({ seats }: Launch): Player[] {
  return seats.map(({ name, level }, seat) => {
    const color = LUDO_PALETTE[seat];
    const id = `player_${seat}`;
    const botDifficulty = level === null ? undefined : (level as BotDifficulty);

    return {
      id,
      name: botDifficulty
        ? `IA (${BOT_DIFFICULTY_LABELS[botDifficulty]})`
        : name.trim() || (seat === 0 ? "Toi" : COLOR_LABELS[color]),
      color,
      pieces: Array.from({ length: 4 }, (_, pieceIndex) => ({
        id: `${color}_piece_${pieceIndex}`,
        playerId: id,
        // -1 = zone d'attente.
        position: -1,
        isSelected: false,
        canMove: false,
      })),
      isActive: seat === 0,
      isBot: botDifficulty !== undefined,
      botDifficulty,
    };
  });
}

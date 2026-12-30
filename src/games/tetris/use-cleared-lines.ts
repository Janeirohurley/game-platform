"use client";

import { useEffect, useState } from "react";

import {
  findClearedLines,
  FLASH_MS,
  sameBoard,
  type ClearedLines,
} from "./cleared-lines";
import type { TetrisState } from "./engine";

const GAIN_MS = 1_100;

/**
 * L'éclat des lignes pleines et les points qu'elles donnent. La partie
 * n'attend jamais : une autre pièce posée arrête l'éclat.
 *
 * `who` change quand `game` n'est plus la suite de ce qu'on regardait (autre
 * joueur suivi, reconnexion) : on ne compare rien.
 */
export function useClearedLines(game: TetrisState, who = "") {
  const [seen, setSeen] = useState({ game, who });
  const [flash, setFlash] = useState<ClearedLines | null>(null);
  const [gain, setGain] = useState<{ points: number } | null>(null);

  if (seen.game !== game || seen.who !== who) {
    setSeen({ game, who });
    if (seen.who !== who || game.lines < seen.game.lines) {
      setFlash(null);
      setGain(null);
    } else if (!sameBoard(seen.game.board, game.board)) {
      const found = findClearedLines(seen.game, game);
      setFlash(found);
      if (found) setGain({ points: game.score - seen.game.score });
    }
  }

  useEffect(() => {
    if (!flash) return;
    const id = window.setTimeout(() => setFlash(null), FLASH_MS);
    return () => window.clearTimeout(id);
  }, [flash]);

  useEffect(() => {
    if (!gain) return;
    const id = window.setTimeout(() => setGain(null), GAIN_MS);
    return () => window.clearTimeout(id);
  }, [gain]);

  return { flash, gain: gain?.points ?? null };
}

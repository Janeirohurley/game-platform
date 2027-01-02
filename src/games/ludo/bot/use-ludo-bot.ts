"use client";

// Pilote un siège BOT dans la partie LOCALE.
//
// Le cerveau (`./bot.ts`) ne sait que choisir un coup. Ce hook fait le
// reste : il attend que ce soit le tour du bot, lance le dé, attend le
// résultat, choisit UN coup légal et l'applique — une seule action à la
// fois, jamais pendant une animation.
//
// Il réutilise exactement les actions du jeu (`onRoll` / `onMove`), donc le
// bot passe par les mêmes règles et les mêmes contrôles qu'un humain : le
// jeu revérifie la légalité avant d'appliquer.
//
// Anti-double-action : chaque « point de décision » (lancer, ou coup) a une
// clé dérivée de l'état (`index du joueur`, `turnStartTime`, `dé`). Une clé
// déjà programmée n'est pas reprogrammée. Comme `movePiece` remet toujours
// `diceValue` à null, un tour supplémentaire repasse bien par un lancer.

import { useEffect, useRef } from "react";
import type { GameState, LudoColor } from "../types/game";
import { movesOf } from "../engine/turns";
import type { RulePiece, SeatedPlayer } from "../utils/rules";
import { powerAfter, QUICK } from "../components/dice-hold";
import { chooseMove } from "./bot";
import type { BotContext, BotDifficulty } from "./types";

/**
 * Le temps qu'une personne prend pour lancer, puis pour choisir : jamais deux
 * fois le même. Il commence quand le dé et les pions sont arrêtés ; un pion
 * capturé finit encore son vol. Comme sur le serveur (`ludo-bot-driver.ts`).
 */
const ROLL_DELAY_MS = [1_100, 1_900] as const;
const MOVE_DELAY_MS = [900, 1_900] as const;
/** Il secoue le dé ou non, et aussi longtemps qu'il veut. */
const HOLD_MS = [400, 1_800] as const;
const between = ([from, to]: readonly [number, number]) => from + Math.random() * (to - from);

export interface LudoBotHandlers {
  /** Le bot n'agit que si la partie est en cours (mode local). */
  enabled: boolean;
  /** Identique au bouton « Lancer le dé » d'un humain, avec sa force. */
  onRoll: (power: number) => void;
  /** Le bot secoue le dé dans sa carte ; null s'il le repose sans lancer. */
  onHold: (power: (() => number) | null) => void;
  /** Joue le pion d'index donné chez le joueur courant (comme un clic). */
  onMove: (pieceIndex: number) => void;
}

function rulePieces(pieces: GameState["players"][number]["pieces"]): RulePiece[] {
  return pieces.map((piece, index) => ({ index, position: piece.position }));
}

/** Construit la vue « règles » de la situation, pour le cerveau. */
function buildContext(state: GameState, color: LudoColor): BotContext {
  const bot = state.players.find((player) => player.color === color);
  const opponents: SeatedPlayer[] = state.players
    .filter((player) => player.color !== color)
    .map((player) => ({ color: player.color, pieces: rulePieces(player.pieces) }));

  return {
    playerCount: state.playerCount,
    variant: state.variant,
    color,
    dice: state.diceValue ?? 0,
    pieces: rulePieces(bot?.pieces ?? []),
    opponents,
  };
}

export function useLudoBot(gameState: GameState, handlers: LudoBotHandlers): void {
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scheduledKeyRef = useRef<string | null>(null);
  const holdingRef = useRef(false);
  const stateRef = useRef(gameState);
  const handlersRef = useRef(handlers);

  // Miroirs des dernières valeurs pour les minuteurs, mis à jour APRÈS le
  // rendu (on ne touche pas aux refs pendant le rendu).
  useEffect(() => {
    stateRef.current = gameState;
    handlersRef.current = handlers;
  });

  useEffect(() => {
    const clear = () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      if (holdingRef.current) handlersRef.current.onHold(null);
      holdingRef.current = false;
    };

    if (!handlers.enabled || gameState.gamePhase !== "playing") {
      clear();
      scheduledKeyRef.current = null;
      return;
    }

    const player = gameState.players[gameState.currentPlayerIndex];
    if (!player?.isBot) {
      // Pas le tour d'un bot : on oublie toute programmation en attente.
      scheduledKeyRef.current = null;
      clear();
      return;
    }

    const dice = gameState.diceValue;
    const key =
      dice === null
        ? `roll:${gameState.currentPlayerIndex}:${gameState.turnStartTime}`
        : `move:${gameState.currentPlayerIndex}:${gameState.turnStartTime}:${dice}`;
    if (scheduledKeyRef.current === key) return;

    clear();
    scheduledKeyRef.current = key;

    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      const latest = stateRef.current;
      const bot = latest.players[latest.currentPlayerIndex];
      if (latest.gamePhase !== "playing" || !bot?.isBot) return;

      if (latest.diceValue === null) {
        if (Math.random() < 0.5) return handlersRef.current.onRoll(QUICK);
        const since = performance.now();
        const held = between(HOLD_MS);
        holdingRef.current = true;
        handlersRef.current.onHold(() => powerAfter(performance.now() - since));
        timerRef.current = setTimeout(() => {
          timerRef.current = null;
          holdingRef.current = false;
          handlersRef.current.onRoll(powerAfter(held));
        }, held);
        return;
      }

      const difficulty: BotDifficulty = bot.botDifficulty ?? "normal";
      const context = buildContext(latest, bot.color);
      const legal = movesOf(latest, latest.diceValue);
      const choice = chooseMove(difficulty, legal, context);
      if (choice) handlersRef.current.onMove(choice.move.pieceIndex);
    }, between(dice === null ? ROLL_DELAY_MS : MOVE_DELAY_MS));

    // Pas de nettoyage ici : le minuteur doit survivre aux re-rendus qui
    // gardent la même clé de décision. Il est annulé plus haut dès que la
    // clé change ou que le tour quitte le bot.
  }, [gameState, handlers]);

  useEffect(
    () => () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    },
    [],
  );
}

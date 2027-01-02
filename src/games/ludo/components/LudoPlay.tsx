"use client";

import { FastForward } from "lucide-react";
import { useRef, useState, useEffect, useEffectEvent, useCallback } from "react";
import type { GameState, Player } from "../types/game";
import { getTrack } from "../utils/positionUtils";
import { movesOf, withMove, withRoll } from "../engine/turns";
import { DEFAULT_PLAYER_COUNT, PIECES_PER_PLAYER, readVariant, type LudoColor } from "../data/track";
import { ofName } from "@/lib/games/paid";
import { boardImage } from "../labels";
import { LudoFrame } from "./ludo-frame";
import { QUICK } from "./dice-hold";
import { throwDice as throwOnBoard } from "./dice-physics";
import { cornersOf, spotOf } from "../pieces";
import { AUTO_PLAY_SECONDS, useAutoPlay } from "./ui/use-auto-play";
import { useLudoShow } from "../use-ludo-show";
import { useLudoView, type LudoCard } from "../use-ludo-view";
import { BackToSetup } from "@/components/back-to-setup";
import { Announcement } from "@/components/game-frame/game-frame";
import { GameLoading } from "@/components/game-frame/game-loading";
import { LocalFrame } from "@/components/game-frame/local-frame";
import { BOT_DIFFICULTY_LABELS } from "../bot/types";
import { useLudoBot } from "../bot/use-ludo-bot";
import { useEndSeen } from "@/components/game-frame/mood";
import { useDocumentVisible } from "@/hooks/use-document-visible";
import { useLocalLaunch } from "@/lib/games/launch";
import { clearGameState, loadGameState, saveGameState } from "@/lib/games/persistence";
import type { Launch } from "@/lib/games/setup";
import { playersFromLaunch } from "../local-players";

/** Clé + version de la sauvegarde (reprise après rafraîchissement). */
const SAVE_KEY = "arena:ludo:local";
const SAVE_VERSION = 1;

/** Le temps de lire le dé avant un coup qui se joue seul (comme le serveur). */
const AUTO_MOVE_MS = 900;

/** Après autant de lancers invalides de suite, le tour passe (comme le serveur). */
const MAX_INVALID = 5;

type Rapier = typeof import("@dimforge/rapier3d-deterministic-compat").default;

/** De 0 à 1, sans que personne puisse le deviner. */
const secret = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;

/** Un lancer depuis la base de cette couleur, entre les pions : le moteur décide seul du nombre. */
function throwFrom(rapier: Rapier, color: LudoColor, playerCount: number, power: number, players: readonly Player[] = []) {
  const { finishedPosition } = getTrack(playerCount);
  const base = Array.from({ length: PIECES_PER_PLAYER }, (_, index) => spotOf(-1, color, index, playerCount));
  const x = base.reduce((sum, spot) => sum + spot.x, 0);
  const z = base.reduce((sum, spot) => sum + spot.z, 0);
  const far = Math.hypot(x, z);
  return throwOnBoard(rapier, {
    power,
    sides: cornersOf(playerCount).length,
    corner: { x: x / far, z: z / far },
    pawns: players.flatMap(({ color, pieces }) =>
      pieces.flatMap(({ position, jailedBy }, index) =>
        jailedBy || position >= finishedPosition ? [] : spotOf(position, color, index, playerCount),
      ),
    ),
    random: secret,
  });
}

/** Le moteur physique, chargé une fois quand une table s'ouvre. */
function useRapier(needed: boolean): Rapier | null {
  const [engine, setEngine] = useState<Rapier | null>(null);
  useEffect(() => {
    if (!needed || engine) return;
    let timer = 0;
    let gone = false;
    const load = async () => {
      try {
        const { default: rapier } = await import("@dimforge/rapier3d-deterministic-compat");
        await rapier.init();
        // Une fois pour rien : le premier vrai lancer part sans attendre.
        throwFrom(rapier, "yellow", DEFAULT_PLAYER_COUNT, 0);
        if (!gone) setEngine(() => rapier);
      } catch (error) {
        console.warn("[ludo] moteur du dé", error);
        if (!gone) timer = window.setTimeout(load, 2_000);
      }
    };
    void load();
    return () => {
      gone = true;
      window.clearTimeout(timer);
    };
  }, [needed, engine]);
  return engine;
}

/** Table vierge : rien n'a encore été choisi. */
function emptyGame(): GameState {
  return {
    players: [],
    currentPlayerIndex: 0,
    diceValue: null,
    gamePhase: "setup",
    winner: null,
    lastRoll: null,
    canRollAgain: false,
    turnStartTime: null,
    autoPlayEnabled: true,
    // Tant que la table n'est pas configurée on dessine un plateau à
    // quatre : c'est la forme par défaut de la partie locale.
    playerCount: DEFAULT_PLAYER_COUNT,
  };
}

/**
 * Ouvre la table préparée sur « Prépare ta partie », ou reprend celle qui était
 * en cours, sinon laisse une table vierge. L'horloge du tour repart de maintenant : le joueur n'était pas
 * là pendant le chargement, le délai d'auto-play ne doit pas avoir expiré.
 */
function bootLudoGame(launch: Launch | null): GameState {
  if (launch) {
    const players = playersFromLaunch(launch);
    return {
      ...emptyGame(),
      players,
      gamePhase: "playing",
      turnStartTime: Date.now(),
      // La taille de la table EST le nombre de joueurs : c'est elle qui
      // pilote la géométrie du plateau, les décalages de départ et les
      // colonnes maison.
      playerCount: players.length,
      variant: readVariant(launch.options.variant),
      hints: launch.options.hints !== "non",
    };
  }
  const saved = loadGameState<GameState>(SAVE_KEY, SAVE_VERSION);
  if (saved?.gamePhase === "playing" && saved.players.length > 0) {
    return { ...saved, winner: null, turnStartTime: Date.now() };
  }
  return emptyGame();
}

/** Les mêmes joueurs, tous les pions rentrés. */
function restartGame({ players, autoPlayEnabled, variant, hints }: GameState): GameState {
  return {
    ...emptyGame(),
    autoPlayEnabled,
    gamePhase: "playing",
    turnStartTime: Date.now(),
    playerCount: players.length,
    variant,
    hints,
    players: players.map((player) => ({
      ...player,
      pieces: player.pieces.map((piece) => ({
        ...piece,
        position: -1,
        jailedBy: undefined,
        isSelected: false,
        canMove: false,
      })),
    })),
  };
}

/** L'image du plateau est là (ou ne viendra pas) : avant, le temps n'avance pas. */
function useBoardReady(picture: string, needed: boolean): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (ready || !needed) return;
    const image = new Image();
    image.onload = image.onerror = () => setReady(true);
    image.src = picture;
    return () => {
      image.onload = image.onerror = null;
    };
  }, [ready, needed, picture]);
  return ready;
}

// Main Play component
export default function LudoPlay() {
  const [showBlockedMessage, setShowBlockedMessage] = useState(false);
  const [paused, setPaused] = useState(false);
  const [card, setCard] = useState<LudoCard>(null);
  const launch = useLocalLaunch("ludo");
  const [gameState, setGameState] = useState<GameState>(() =>
    bootLudoGame(launch),
  );

  const { players, currentPlayerIndex, diceValue, playerCount, variant } = gameState;
  /** Le joueur dont le seul coup vient de se jouer seul. */
  const [forced, setForced] = useState<string | null>(null);
  const current = players[currentPlayerIndex];
  // Ce que l'œil suit (dé, pas du pion) : la partie, elle, est déjà plus loin.
  const show = useLudoShow(
    players,
    getTrack(playerCount).finishedPosition,
    diceValue,
  );
  const { throwDice, shakeDice, busy } = show;

  // Un lancer est « en vol » entre le clic et le résultat de l'animation.
  // Tant qu'il l'est, tout nouveau lancer est refusé : c'est ce qui ferme la
  // fenêtre pendant laquelle on pouvait relancer et fausser le tour.
  const rollPendingRef = useRef(false);
  /** Les lancers invalides de suite du joueur courant. */
  const invalidRef = useRef(0);

  // Onglet visible : la partie locale (bot + auto-play) se fige quand on ne la
  // regarde pas, comme les autres jeux.
  const visible = useDocumentVisible();
  const rapier = useRapier(players.length > 0);
  const boardReady = useBoardReady(boardImage(playerCount, variant), players.length > 0) && rapier !== null;

  // Mirroir la table en cours pour la reprendre après un rechargement ; un
  // écran de configuration ou une partie terminée n'a rien à reprendre.
  useEffect(() => {
    if (gameState.gamePhase === "playing") {
      saveGameState<GameState>(SAVE_KEY, SAVE_VERSION, gameState);
    } else {
      clearGameState(SAVE_KEY);
    }
  }, [gameState]);

  // Tour d'un bot ? Les commandes HUMAINES (lancer, clic de pion) sont
  // alors neutralisées : seul le pilote du bot agit, pour éviter qu'un
  // joueur ne joue « à la place » de l'IA ou ne double les coups.
  const isBotTurn = current?.isBot ?? false;

  // Game Logic Functions
  // Applique un coup par INDEX de pion chez le joueur courant. Le moteur
  // (`engine/turns.ts`) décide du reste : capture, victoire, tour suivant ou
  // tour supplémentaire. Un seul chemin pour l'humain et pour le bot, donc
  // les mêmes règles et les mêmes contrôles.
  const applyMoveIndex = (pieceIndex: number) => {
    setGameState((prev) =>
      withMove(prev, prev.currentPlayerIndex, pieceIndex, Date.now()),
    );
  };

  // Lancer brut du dé : l'action réelle, sans garde d'humain. Le bot l'appelle
  // directement ; l'humain passe par `handleRollDice`, bloqué pendant le tour
  // d'un bot. Un lancer déjà en vol est refusé, donc on ne peut pas relancer
  // pendant l'animation et fausser le tour.
  const beginRoll = useCallback(
    (power: number, specificValue?: number) => {
      if (busy || !current || !rapier || rollPendingRef.current) return;
      rollPendingRef.current = true;
      setForced(null);
      let thrown = throwFrom(rapier, current.color, playerCount, power, gameState.players);
      // Un chiffre du clavier : on relance jusqu'à l'obtenir, sans jamais corriger le dé.
      for (let i = 0; specificValue && thrown.value !== specificValue && i < 200; i += 1) {
        thrown = throwFrom(rapier, current.color, playerCount, power, gameState.players);
      }
      const { value } = thrown;
      const nothing = value !== null && movesOf(gameState, value).length === 0;
      invalidRef.current = value === null ? invalidRef.current + 1 : 0;
      const passes = invalidRef.current >= MAX_INVALID;
      if (passes) invalidRef.current = 0;
      // Le résultat n'est appliqué qu'une fois le dé posé, et une seule fois.
      throwDice({ player: current.id, value, nothing, passes, thrown }, () => {
        rollPendingRef.current = false;
        setGameState((prev) =>
          value !== null
            ? withRoll(prev, value, Date.now())
            : {
                ...prev,
                currentPlayerIndex: passes
                  ? (prev.currentPlayerIndex + 1) % prev.players.length
                  : prev.currentPlayerIndex,
                turnStartTime: Date.now(),
              },
        );
      });
    },
    [busy, current, gameState, playerCount, rapier, throwDice],
  );

  const handleRollDice = useCallback((power: number) => {
    if (isBotTurn) return;
    beginRoll(power);
  }, [isBotTurn, beginRoll]);

  // Coup d'un humain, depuis un pion ou son bouton. Gardes : tour d'un bot
  // exclu, pion jouable requis, dé posé.
  const handlePieceIndexSelect = (pieceIndex: number) => {
    if (isBotTurn) return;
    const piece =
      gameState.players[gameState.currentPlayerIndex]?.pieces[pieceIndex];
    if (!piece?.canMove || gameState.diceValue === null) return;
    applyMoveIndex(pieceIndex);
  };

  // Coup demandé par le bot (index de pion chez le joueur courant). Passe
  // par le même `applyMoveIndex`, mais sans la garde réservée aux humains.
  const handleBotMove = (pieceIndex: number) => {
    const player = gameState.players[gameState.currentPlayerIndex];
    const piece = player?.pieces[pieceIndex];
    if (!piece?.canMove || gameState.diceValue === null) return;
    applyMoveIndex(pieceIndex);
  };

  // Auto-play (humain inactif). Le tour d'un bot est piloté par
  // `useLudoBot` : l'auto-play ne s'en mêle pas, sinon deux pilotes
  // joueraient le même tour.
  const performAutoPlay = () => {
    const currentPlayer = gameState.players[gameState.currentPlayerIndex];
    if (currentPlayer?.isBot) return;

    if (gameState.diceValue === null) {
      handleRollDice(QUICK);
      return;
    }

    const moveable = currentPlayer.pieces
      .map((piece, index) => ({ piece, index }))
      .filter((entry) => entry.piece.canMove);

    if (moveable.length === 0) {
      // Le moteur a déjà passé la main quand aucun pion ne bouge : ceci n'est
      // qu'un filet de sécurité pour ne jamais bloquer la table.
      setGameState((prev) => ({
        ...prev,
        currentPlayerIndex:
          (prev.currentPlayerIndex + 1) % prev.players.length,
        diceValue: null,
        canRollAgain: false,
        turnStartTime: Date.now(),
      }));
      return;
    }

    // Priorité : sortir de base ou d'un cachot, puis finir, puis le premier jouable.
    const { finishedPosition } = getTrack(gameState.playerCount);
    const priority =
      moveable.find((entry) => entry.piece.position === -1) ||
      moveable.find(
        (entry) => entry.piece.position + gameState.diceValue! === finishedPosition,
      ) ||
      moveable[0];

    applyMoveIndex(priority.index);
  };

  // « C'est à toi » : un souffle de vibration quand la main passe à un siège
  // humain. Les sièges IA ne vibrent pas, et l'API est absente de bien des
  // navigateurs (iOS) — on la sollicite sans jamais la supposer présente.
  const prevTurnIndexRef = useRef(gameState.currentPlayerIndex);
  useEffect(() => {
    if (gameState.gamePhase !== "playing") return;
    if (prevTurnIndexRef.current === gameState.currentPlayerIndex) return;
    prevTurnIndexRef.current = gameState.currentPlayerIndex;
    const player = gameState.players[gameState.currentPlayerIndex];
    if (!player || player.isBot) return;
    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
      navigator.vibrate([35, 40, 35]);
    }
  }, [gameState.currentPlayerIndex, gameState.gamePhase, gameState.players]);

  // Une fenêtre ouverte arrête le temps et les robots, comme la pause. Le dé et
  // les pions finissent leur mouvement avant le coup suivant.
  const running = boardReady && visible && !paused && !card && !busy;

  // Pilote les sièges IA de la partie locale. Ne fait rien s'il n'y a pas
  // de bot assis (voir `use-ludo-bot.ts`).
  useLudoBot(gameState, {
    enabled: gameState.gamePhase === "playing" && running,
    onRoll: beginRoll,
    onHold: (power) => shakeDice(power && { player: current.id, power }),
    onMove: handleBotMove,
  });

  // Un seul coup possible n'est pas un choix : il se joue seul, comme en ligne.
  const jouables = current?.pieces.flatMap(({ canMove }, index) => (canMove ? [index] : [])) ?? [];
  const seul =
    gameState.gamePhase === "playing" && running && !isBotTurn && diceValue !== null && jouables.length === 1
      ? jouables[0]
      : null;
  const playAlone = useEffectEvent((pieceIndex: number) => {
    setForced(current.id);
    applyMoveIndex(pieceIndex);
  });
  useEffect(() => {
    if (seul === null) return;
    const timer = window.setTimeout(() => playAlone(seul), AUTO_MOVE_MS);
    return () => window.clearTimeout(timer);
  }, [seul, gameState.turnStartTime]);

  const secondsLeft = useAutoPlay({
    startTime: gameState.turnStartTime,
    enabled:
      gameState.autoPlayEnabled &&
      !isBotTurn &&
      gameState.gamePhase === "playing",
    running,
    onAutoPlay: performAutoPlay,
  });

  const humans = players.filter(({ isBot }) => !isBot).length;
  const view = useLudoView({
    players,
    current,
    dice: diceValue,
    playerCount,
    variant,
    hints: gameState.hints,
    forced,
    phase: gameState.gamePhase,
    show,
    who: ({ isBot }) => (isBot ? "theirs" : humans > 1 ? "shared" : "mine"),
    isMe: ({ isBot }) => !isBot && humans === 1,
    byName: false,
    canAct: !isBotTurn,
    paused,
    card,
    onCard: setCard,
    secondsLeft,
    secondsTotal: AUTO_PLAY_SECONDS,
    onRoll: handleRollDice,
    onHold: (power) => shakeDice(power && { player: current.id, power }),
    onMove: handlePieceIndexSelect,
    onDigit: (digit) => beginRoll(QUICK, digit),
    onBusyKey: () => {
      setShowBlockedMessage(true);
      setTimeout(() => setShowBlockedMessage(false), 2000);
    },
  });

  const { winner } = gameState;
  const over = useEndSeen(winner !== null && !busy);

  if (gameState.gamePhase === "setup") return <BackToSetup slug="ludo" />;
  if (!boardReady) return <GameLoading />;

  return (
    <LocalFrame
      frame={LudoFrame}
      slug="ludo"
      seats={playerCount}
      paused={paused}
      onPause={setPaused}
      onRestart={() => {
        // Un dé encore en l'air ne compte pas pour la nouvelle partie.
        rollPendingRef.current = false;
        invalidRef.current = 0;
        show.reset();
        setGameState(restartGame);
      }}
      keepsGame
      pauseCard={{ content: view.standings }}
      end={
        winner && over
          ? {
              title:
                winner.name === "Toi" ? "Bien joué !" : `${winner.name} gagne !`,
              text: (
                <>
                  {winner.name === "Toi"
                    ? "Tes 4 pions sont arrivés."
                    : `Les 4 pions ${ofName(winner.name)} sont arrivés.`}
                  {view.standings}
                </>
              ),
              image: view.winnerImage(winner),
              mood: view.endMood(winner.isBot ? "lost" : "won"),
            }
          : null
      }
      players={players.map((player) => ({
        id: player.id,
        name: player.name,
        info: player.isBot
          ? BOT_DIFFICULTY_LABELS[player.botDifficulty ?? "normal"]
          : undefined,
        bot: player.isBot,
        ...view.seat(player),
      }))}
      actions={[
        {
          label: gameState.autoPlayEnabled
            ? "Lancer automatique : oui"
            : "Lancer automatique : non",
          icon: FastForward,
          pressed: gameState.autoPlayEnabled,
          onClick: () =>
            setGameState((prev) => ({
              ...prev,
              autoPlayEnabled: !prev.autoPlayEnabled,
              turnStartTime: Date.now(),
            })),
        },
        ...view.actions,
      ]}
      announcement={
        showBlockedMessage && (
          <Announcement>Le dé roule déjà, attends un peu.</Announcement>
        )
      }
      card={view.card}
    >
      {view.board}
    </LocalFrame>
  );
}

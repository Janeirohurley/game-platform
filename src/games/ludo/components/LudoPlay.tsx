"use client";

import { Canvas } from "@react-three/fiber";
import { Camera, ListOrdered, TimerReset, Volume2, VolumeX } from "lucide-react";
import { Suspense, useRef, useState, useEffect, useCallback } from "react";
import type { GamePiece, GameState } from "../types/game";
import { getTrack } from "../utils/positionUtils";
import { destinationOf } from "../utils/rules";
import { withMove, withRoll } from "../engine/turns";
import { DEFAULT_PLAYER_COUNT } from "../data/track";
import { COLOR_LABELS, themeFor } from "../data/boardTheme";
import LudoBoard from "./board/LudoBoard";
import LudoScene, { LUDO_CANVAS_PROPS, ludoFraming } from "./board/LudoScene";
import { useLudoCamera } from "./camera/use-ludo-camera";
import MoveSelector from "./ui/MoveSelector";
import { Ranking } from "./ui/ranking";
import { useAutoPlay } from "./ui/use-auto-play";
import { BackToSetup } from "@/components/back-to-setup";
import { FrameCamera } from "@/components/game-frame/frame-camera";
import {
  Announcement,
  BigButton,
  TurnMessage,
} from "@/components/game-frame/game-frame";
import { isPageKey } from "@/components/game-frame/keys";
import { LocalFrame } from "@/components/game-frame/local-frame";
import { BOT_DIFFICULTY_LABELS } from "../bot/types";
import { useLudoBot } from "../bot/use-ludo-bot";
import { playSound } from "@/lib/sounds";
import { useSoundMute } from "@/lib/use-sound-mute";
import { useDocumentVisible } from "@/hooks/use-document-visible";
import { useLocalLaunch } from "@/lib/games/launch";
import { clearGameState, loadGameState, saveGameState } from "@/lib/games/persistence";
import type { Launch } from "@/lib/games/setup";
import { playersFromLaunch } from "../local-players";

/** Clé + version de la sauvegarde (reprise après rafraîchissement). */
const SAVE_KEY = "arena:ludo:local";
const SAVE_VERSION = 1;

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
    };
  }
  const saved = loadGameState<GameState>(SAVE_KEY, SAVE_VERSION);
  if (saved?.gamePhase === "playing" && saved.players.length > 0) {
    return { ...saved, winner: null, turnStartTime: Date.now() };
  }
  return emptyGame();
}

/** Les mêmes joueurs, tous les pions rentrés. */
function restartGame({ players, autoPlayEnabled }: GameState): GameState {
  return {
    ...emptyGame(),
    autoPlayEnabled,
    gamePhase: "playing",
    turnStartTime: Date.now(),
    playerCount: players.length,
    players: players.map((player) => ({
      ...player,
      pieces: player.pieces.map((piece) => ({
        ...piece,
        position: -1,
        isSelected: false,
        canMove: false,
      })),
    })),
  };
}

// Main Play component
export default function LudoPlay() {
  const [showBlockedMessage, setShowBlockedMessage] = useState(false);
  const [paused, setPaused] = useState(false);
  const { muted, toggleMuted } = useSoundMute();
  const { rig, panel: cameraPanel, toggleRotation } = useLudoCamera({ pan: true });
  const launch = useLocalLaunch("ludo");
  const [gameState, setGameState] = useState<GameState>(() =>
    bootLudoGame(launch),
  );

  // Valeurs les plus récentes pour le gestionnaire clavier global, lié une
  // seule fois : sans ça il lirait un état figé entre deux rendus.
  const gameStateRef = useRef(gameState);
  useEffect(() => {
    gameStateRef.current = gameState;
  }, [gameState]);

  const ludoBoardRef = useRef<{
    throwDice: () => void;
    throwDiceWithValue: (value?: number) => void;
    isDiceAnimating: boolean;
  }>(null);

  // Un lancer est « en vol » entre le clic et le résultat de l'animation.
  // Tant qu'il l'est, tout nouveau lancer est refusé : c'est ce qui ferme la
  // fenêtre pendant laquelle on pouvait relancer et fausser le tour.
  const rollPendingRef = useRef(false);

  // Onglet visible : la partie locale (bot + auto-play) se fige quand on ne la
  // regarde pas, comme les autres jeux.
  const visible = useDocumentVisible();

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
  const isBotTurn = gameState.players[gameState.currentPlayerIndex]?.isBot ?? false;

  // Game Logic Functions
  // Applique un coup par INDEX de pion chez le joueur courant. Le moteur
  // (`engine/turns.ts`) décide du reste : capture, victoire, tour suivant ou
  // tour supplémentaire. Un seul chemin pour l'humain et pour le bot, donc
  // les mêmes règles et les mêmes contrôles.
  const applyMoveIndex = (pieceIndex: number) => {
    playSound("pieceMove");
    setGameState((prev) =>
      withMove(prev, prev.currentPlayerIndex, pieceIndex, Date.now()),
    );
  };

  // Lancer brut du dé : l'action réelle, sans garde d'humain. Le bot l'appelle
  // directement ; l'humain passe par `handleRollDice`, bloqué pendant le tour
  // d'un bot. Un lancer déjà en vol est refusé, donc on ne peut pas relancer
  // pendant l'animation et fausser le tour.
  const beginRoll = useCallback((specificValue?: number) => {
    const board = ludoBoardRef.current;
    if (!board || board.isDiceAnimating) return;
    if (rollPendingRef.current) return;
    rollPendingRef.current = true;
    playSound("diceRoll");
    board.throwDiceWithValue(specificValue);
  }, []);

  const rollDice = useCallback(() => beginRoll(), [beginRoll]);

  const handleRollDice = useCallback(() => {
    if (isBotTurn) return;
    beginRoll();
  }, [isBotTurn, beginRoll]);

  const handlePieceClick = (piece: GamePiece) => {
    if (isBotTurn) return;
    if (!piece.canMove || gameState.diceValue === null) return;
    const pieceIndex = gameState.players[
      gameState.currentPlayerIndex
    ]?.pieces.findIndex((candidate) => candidate.id === piece.id);
    if (pieceIndex === undefined || pieceIndex < 0) return;
    applyMoveIndex(pieceIndex);
  };

  // Même coup, déclenché depuis le sélecteur de pion (bouton HTML). Mêmes
  // gardes que le clic 3D : tour d'un bot exclu, pion jouable requis, dé posé.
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

  // Référence au dernier sélecteur de pion, pour le raccourci clavier.
  const selectPieceRef = useRef(handlePieceIndexSelect);
  useEffect(() => {
    selectPieceRef.current = handlePieceIndexSelect;
  });

  // Auto-play (humain inactif). Le tour d'un bot est piloté par
  // `useLudoBot` : l'auto-play ne s'en mêle pas, sinon deux pilotes
  // joueraient le même tour.
  const performAutoPlay = () => {
    const currentPlayer = gameState.players[gameState.currentPlayerIndex];
    if (currentPlayer?.isBot) return;

    if (gameState.diceValue === null) {
      handleRollDice();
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

    const track = getTrack(gameState.playerCount);
    // Priorité : sortir de base, puis finir, puis le premier jouable.
    const priority =
      moveable.find((entry) => entry.piece.position === -1) ||
      moveable.find(
        (entry) =>
          destinationOf(
            { index: 0, position: entry.piece.position },
            gameState.diceValue!,
            track.finishedPosition,
          ) === track.finishedPosition,
      ) ||
      moveable[0];

    applyMoveIndex(priority.index);
  };

  // Résultat du dé, émis par l'animation du plateau. C'est le SEUL canal
  // d'entrée d'un lancer : un résultat n'est accepté que si un lancer est en
  // vol, donc un même lancer ne peut pas être appliqué deux fois. On applique
  // immédiatement (plus de `setTimeout`) : plus de fenêtre pendant laquelle
  // un résultat retardé s'appliquait au mauvais joueur.
  const handleDiceResult = (value: number) => {
    if (!rollPendingRef.current) return;
    rollPendingRef.current = false;
    setGameState((prev) => withRoll(prev, value, Date.now()));
  };

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (paused || gameState.gamePhase !== "playing" || isPageKey(event)) return;
      // Check if dice is currently animating - if so, show blocked message and ignore key presses
      if (ludoBoardRef.current?.isDiceAnimating) {
        setShowBlockedMessage(true);
        setTimeout(() => setShowBlockedMessage(false), 2000);
        return;
      }

      if (event.code === "Space") {
        event.preventDefault();
        toggleRotation();
      }

      // Handle Enter key for random dice throw
      if (event.code === "Enter" || event.code === "NumpadEnter") {
        event.preventDefault();
        if (gameState.gamePhase === "playing") {
          handleRollDice();
        }
      }

      // Touches 1-6. Deux usages selon l'état :
      //   - un dé attend d'être joué : la touche N choisit le N-ième pion
      //     jouable, dans l'ordre du sélecteur à l'écran ;
      //   - aucun dé posé : la touche force une valeur (débogage / compat).
      // On passe par les mêmes fonctions que les boutons, jamais à côté.
      const key = event.key;
      const code = event.code;
      const keyCode = event.keyCode;

      if (gameState.gamePhase === "playing" && !isBotTurn) {
        const digit = [1, 2, 3, 4, 5, 6].find(
          (value) =>
            key === String(value) ||
            code === `Digit${value}` ||
            code === `Numpad${value}` ||
            keyCode === 48 + value,
        );

        if (digit !== undefined) {
          const state = gameStateRef.current;
          if (state.diceValue !== null) {
            // Choix d'un pion : ne JAMAIS relancer tant qu'un dé attend.
            event.preventDefault();
            const movable = state.players[state.currentPlayerIndex]?.pieces
              .map((piece, index) => ({ piece, index }))
              .filter((entry) => entry.piece.canMove);
            const choice = movable?.[digit - 1];
            if (choice) selectPieceRef.current(choice.index);
          } else {
            // Force la valeur : le résultat viendra de l'animation, comme
            // un clic. Appeler `handleDiceResult` ici doublerait le lancer.
            event.preventDefault();
            beginRoll(digit);
          }
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [gameState.gamePhase, isBotTurn, handleRollDice, beginRoll, paused, toggleRotation]);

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

  // Pilote les sièges IA de la partie locale. Ne fait rien s'il n'y a pas
  // de bot assis (voir `use-ludo-bot.ts`).
  useLudoBot(gameState, {
    enabled: gameState.gamePhase === "playing" && visible && !paused,
    onRoll: rollDice,
    onMove: handleBotMove,
  });

  const secondsLeft = useAutoPlay({
    startTime: gameState.turnStartTime,
    enabled:
      gameState.autoPlayEnabled &&
      !isBotTurn &&
      gameState.gamePhase === "playing",
    running: visible && !paused,
    onAutoPlay: performAutoPlay,
  });

  if (gameState.gamePhase === "setup") return <BackToSetup slug="ludo" />;

  const { players, currentPlayerIndex, diceValue, lastRoll } = gameState;
  const palette = themeFor(getTrack(gameState.playerCount).shape).players;
  const current = players[currentPlayerIndex];
  const canChoose =
    !isBotTurn && current.pieces.some((piece) => piece.canMove);

  return (
    <LocalFrame
      slug="ludo"
      paused={paused}
      onPause={setPaused}
      onRestart={() => {
        // Un dé encore en l'air ne compte pas pour la nouvelle partie.
        rollPendingRef.current = false;
        setGameState(restartGame);
      }}
      keepsGame
      end={
        gameState.winner && {
          title:
            gameState.winner.name === "Toi"
              ? "Bien joué !"
              : `${gameState.winner.name} gagne !`,
          text: "Ses quatre pions sont arrivés.",
        }
      }
      players={players.map((player, index) => ({
        id: player.id,
        name: player.name,
        info: player.isBot
          ? BOT_DIFFICULTY_LABELS[player.botDifficulty ?? "normal"]
          : COLOR_LABELS[player.color],
        color: palette[player.color],
        active: gameState.gamePhase === "playing" && index === currentPlayerIndex,
        secondsLeft,
      }))}
      actions={[
        {
          label: gameState.autoPlayEnabled
            ? "Lancer automatique : oui"
            : "Lancer automatique : non",
          icon: TimerReset,
          pressed: gameState.autoPlayEnabled,
          onClick: () =>
            setGameState((prev) => ({
              ...prev,
              autoPlayEnabled: !prev.autoPlayEnabled,
              turnStartTime: Date.now(),
            })),
        },
        { label: "Caméra", icon: Camera, panel: cameraPanel },
        {
          label: muted ? "Remettre le son" : "Couper le son",
          icon: muted ? VolumeX : Volume2,
          onClick: toggleMuted,
        },
        {
          label: "Classement",
          icon: ListOrdered,
          panel: <Ranking gameState={gameState} />,
        },
      ]}
      announcement={
        showBlockedMessage ? (
          <Announcement>Le dé roule déjà, attends un peu.</Announcement>
        ) : diceValue !== null ? (
          <Announcement>
            {current.name === "Toi" ? "Tu as fait" : `${current.name} : dé`}{" "}
            {diceValue}
          </Announcement>
        ) : (
          lastRoll !== null && <Announcement>Dernier dé : {lastRoll}</Announcement>
        )
      }
      bottom={
        canChoose ? (
          <MoveSelector
            gameState={gameState}
            onSelectPiece={handlePieceIndexSelect}
          />
        ) : isBotTurn ? (
          <TurnMessage>{current.name} joue…</TurnMessage>
        ) : (
          <BigButton
            disabled={diceValue !== null && !gameState.canRollAgain}
            onClick={() => {
              playSound("buttonClick");
              handleRollDice();
            }}
          >
            Lancer le dé
          </BigButton>
        )
      }
    >
      {/* LUDO_CANVAS_PROPS : ombres, dpr jusqu'à 2x (écrans 4K), MSAA, plan
          proche à 0.5 contre le scintillement. */}
      <Canvas {...LUDO_CANVAS_PROPS}>
        <LudoScene playerCount={gameState.playerCount} />
        {/* Le dé et les textes arrivent après : sans ce Suspense, tout le
            canvas serait démonté puis perdu. */}
        <Suspense fallback={null}>
          <LudoBoard
            ref={ludoBoardRef}
            gameState={gameState}
            onPieceClick={handlePieceClick}
            onDiceResult={handleDiceResult}
          />
        </Suspense>
        <FrameCamera {...ludoFraming(gameState.playerCount)} />
        {rig}
      </Canvas>
    </LocalFrame>
  );
}

"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef } from "react";
import { Canvas } from "@react-three/fiber";
import { Camera, ListOrdered, Volume2, VolumeX } from "lucide-react";
import type { Room } from "@colyseus/sdk";

import type {
  GamePiece,
  GameState,
  Player as BoardPlayer,
} from "@/games/ludo/types/game";
import { FrameCamera } from "@/components/game-frame/frame-camera";
import {
  Announcement,
  BigButton,
  TurnMessage,
} from "@/components/game-frame/game-frame";
import { useAnnouncement } from "@/components/game-frame/use-announcement";
import { OnlineFrame } from "@/components/realtime/match";
import { useTurnSeconds } from "@/lib/realtime/use-turn-countdown";
import { ordinal } from "@/lib/games/stake";
import { playSound } from "@/lib/sounds";
import { useSoundMute } from "@/lib/use-sound-mute";
import type { LudoPlayerView } from "@/lib/realtime/types";

import { finishedPositionFor } from "../data/boardPositions";
import {
  DEFAULT_PLAYER_COUNT,
  isLudoColor,
  type LudoColor,
} from "../data/track";
import { getTrack } from "../utils/positionUtils";
import { COLOR_LABELS, themeFor } from "../data/boardTheme";
import LudoBoard from "../components/board/LudoBoard";
import LudoScene, {
  LUDO_CANVAS_PROPS,
  ludoFraming,
} from "../components/board/LudoScene";
import MoveSelector from "../components/ui/MoveSelector";
import { Ranking } from "../components/ui/ranking";
import { useLudoCamera } from "../components/camera/use-ludo-camera";

export interface ServerLudoSnapshot {
  gameId: string;
  gameName: string;
  minPlayers: number;
  maxPlayers: number;
  targetPlayers: number;
  phase: "waiting" | "ready" | "playing" | "finished" | "closed";
  hostUserId: string;
  players: LudoPlayerView[];
  currentTurn: string;
  diceValue: number;
  turnDeadline: number;
  turnDurationMs: number;
  winnerUserId: string;
}

export interface OnlineLudoPlayProps {
  room: Room;
  snapshot: ServerLudoSnapshot;
  viewerUserId: string;
}

/**
 * Server-driven Ludo view.
 *
 * The authoritative state lives on the Colyseus server. This component:
 *   - mirrors `snapshot` into the `GameState` shape the existing 3D
 *     board already consumes (no visual rewrite),
 *   - sends *intents* only (`rollDice`, `movePiece`),
 *   - never computes rules locally — the server decides everything.
 */
export function OnlineLudoPlay({
  room,
  snapshot,
  viewerUserId,
}: OnlineLudoPlayProps) {
  const [news, say] = useAnnouncement();

  const { rig, panel } = useLudoCamera({ pan: false });

  const { muted, toggleMuted } = useSoundMute();

  const boardRef = useRef<{
    throwDice: () => void;
    throwDiceWithValue: (value?: number) => void;
    isDiceAnimating: boolean;
  }>(null);

  // Latest roster, so a notice can name who did what without making the
  // subscription below re-run on every state patch.
  const snapshotRef = useRef(snapshot);
  useEffect(() => {
    snapshotRef.current = snapshot;
  }, [snapshot]);

  // Everything the room tells about the game. Arrivals and departures
  // belong to the table: see `MatchScreen`.
  useEffect(() => {
    const nameOf = (userId: string) =>
      snapshotRef.current.players.find((player) => player.userId === userId)
        ?.name ?? "Quelqu’un";

    /*
     * The roll arrives as an event, not as a state change.
     *
     * State reaches clients as periodic patches, so a roll that leaves
     * nothing to play — cleared in the same server tick — never shows up
     * in one. Animating from the event instead means every player sees
     * the dice turn, and sees the same number.
     */
    const offDice = room.onMessage(
      "diceRolled",
      (message: {
        userId: string;
        name?: string;
        value: number;
        playable?: number;
      }) => {
        playSound("diceRoll");
        boardRef.current?.throwDiceWithValue(message.value);

        const mine = message.userId === viewerUserId;
        const who = mine ? "Tu as fait" : `${message.name ?? nameOf(message.userId)} a fait`;
        say(
          message.playable === 0
            ? `${who} ${message.value}, rien à jouer.`
            : `${who} ${message.value}.`,
        );
      },
    );

    const offAuto = room.onMessage(
      "autoMoved",
      (message: { userId: string }) => {
        say(
          message.userId === viewerUserId
            ? "Un seul coup possible, il est joué pour toi."
            : `${nameOf(message.userId)} n’avait qu’un coup.`,
        );
      },
    );

    const offCaptured = room.onMessage(
      "pieceCaptured",
      (message: { userId: string; byUserId: string }) => {
        playSound("capture");
        if (message.byUserId === viewerUserId) {
          say("Capture ! Tu rejoues.");
        } else if (message.userId === viewerUserId) {
          say("Un de tes pions est capturé !");
        } else {
          say(`${nameOf(message.byUserId)} a capturé un pion.`);
        }
      },
    );

    const offArrived = room.onMessage(
      "playerArrived",
      (message: { userId: string; name: string; place: number }) => {
        playSound("win");
        say(
          `${message.userId === viewerUserId ? "Tu es" : `${message.name} est`} ${ordinal(message.place)} ! On joue pour la place suivante.`,
        );
      },
    );

    const offFinished = room.onMessage("gameFinished", () =>
      playSound("win"),
    );

    return () => {
      offDice();
      offAuto();
      offCaptured();
      offArrived();
      offFinished();
    };
  }, [room, viewerUserId, say]);

  const isMyTurn = snapshot.currentTurn === viewerUserId;
  const dice = snapshot.diceValue;

  // « C'est à toi » : un souffle de vibration quand la main me revient.
  // L'API manque à bien des navigateurs (iOS) — on la sollicite sans la
  // supposer présente.
  const wasMyTurn = useRef(false);
  useEffect(() => {
    const myTurn = snapshot.phase === "playing" && isMyTurn;
    if (myTurn && !wasMyTurn.current) {
      if (typeof navigator !== "undefined" && "vibrate" in navigator) {
        navigator.vibrate([35, 40, 35]);
      }
    }
    wasMyTurn.current = myTurn;
  }, [isMyTurn, snapshot.phase]);

  /*
   * Table size, clamped to what the board can actually draw.
   *
   * `targetPlayers` is the authoritative choice and is validated by the
   * base room against the registry, so a hostile client cannot ask for a
   * 99-player table. The clamp is a render-side belt-and-braces so a
   * snapshot from a future registry change cannot produce a board with
   * no seats.
   */
  const playerCount = Math.min(
    6,
    Math.max(2, Math.trunc(snapshot.targetPlayers) || DEFAULT_PLAYER_COUNT),
  );
  const finishedPosition = finishedPositionFor(playerCount);

  // Which of my pieces can legally move, according to the SERVER state.
  // This is display filtering only — the server re-validates every move.
  const movablePieceIndexes = useMemo(() => {
    if (!isMyTurn || dice < 1 || dice > 6) return new Set<number>();
    const me = snapshot.players.find((player) => player.userId === viewerUserId);
    if (!me) return new Set<number>();
    const movable = new Set<number>();
    for (const piece of me.pieces) {
      // The finished center — no piece ever moves from there.
      if (piece.position === finishedPosition) continue;
      // Leaving base requires a 6; the finish is reached by EXACT count,
      // so `position + dice === FINISHED_POSITION` is legal and must stay
      // clickable — the old `<= 56` filter made every finishing move
      // unplayable, stranding pieces on the last home-column cell.
      if (piece.position === -1) {
        if (dice === 6) movable.add(piece.index);
        continue;
      }
      if (piece.position + dice <= finishedPosition) {
        movable.add(piece.index);
      }
    }
    return movable;
  }, [isMyTurn, dice, snapshot.players, viewerUserId, finishedPosition]);

  // Mirror server state into the board's GameState shape.
  const gameState: GameState = useMemo(() => {
    const { colors } = getTrack(playerCount);
    const players: BoardPlayer[] = snapshot.players.map((player, seat) => {
      // The server hands out the colors at the start: until then, the one of
      // the seat. The last fallback keeps the board drawable.
      const color: LudoColor = isLudoColor(player.color)
        ? player.color
        : (colors[seat] ?? "yellow");
      const pieces: GamePiece[] = player.pieces.map((piece) => ({
        id: `${player.userId}:${piece.index}`,
        playerId: player.userId,
        position: piece.position,
        isSelected: false,
        canMove:
          player.userId === viewerUserId &&
          movablePieceIndexes.has(piece.index),
      }));
      return {
        id: player.userId,
        name: player.name,
        color,
        pieces,
        isActive: player.userId === snapshot.currentTurn,
      };
    });

    return {
      players,
      currentPlayerIndex: Math.max(
        0,
        players.findIndex((player) => player.id === snapshot.currentTurn),
      ),
      diceValue: dice >= 1 ? dice : null,
      gamePhase:
        snapshot.phase === "finished"
          ? "finished"
          : snapshot.phase === "playing"
            ? "playing"
            : "setup",
      winner: null,
      lastRoll: dice >= 1 ? dice : null,
      canRollAgain: false,
      turnStartTime: snapshot.turnDeadline || null,
      autoPlayEnabled: false,
      // The table geometry follows the size the HOST CHOSE, not the
      // number of players currently seated: a 6-player table that has
      // only received one join request is already a 6-player board, and
      // its start offsets must not move under the players as they sit.
      playerCount: playerCount,
    };
  }, [snapshot, movablePieceIndexes, viewerUserId, dice, playerCount]);

  const handleRollDice = useCallback(() => {
    if (!isMyTurn || dice !== 0) return;
    playSound("diceRoll");
    room.send("rollDice", {});
  }, [room, isMyTurn, dice]);

  /**
   * The board reports the value its own animation settled on. Ignored:
   * the server already decided, and the spin was started from its
   * `diceRolled` event.
   */
  const handleDiceResult = useCallback(() => {}, []);

  const handlePieceIndexSelect = useCallback(
    (pieceIndex: number) => {
      if (!isMyTurn) return;
      if (!movablePieceIndexes.has(pieceIndex)) return;
      room.send("movePiece", { pieceIndex });
    },
    [room, isMyTurn, movablePieceIndexes],
  );

  const handlePieceClick = useCallback(
    (piece: GamePiece) => {
      handlePieceIndexSelect(Number(piece.id.split(":")[1]));
    },
    [handlePieceIndexSelect],
  );

  const winner = snapshot.players.find(
    (player) => player.userId === snapshot.winnerUserId,
  );

  const myPlace =
    snapshot.players.find(({ userId }) => userId === viewerUserId)?.place ?? 0;

  const palette = themeFor(getTrack(playerCount).shape).players;
  const secondsLeft = useTurnSeconds(
    snapshot.turnDurationMs,
    `${snapshot.currentTurn}-${snapshot.turnDeadline}`,
  );
  const current = gameState.players[gameState.currentPlayerIndex];

  return (
    <OnlineFrame
      playerDetails={(player, seat) => {
        const color =
          gameState.players.find(({ id }) => id === player.userId)?.color ??
          gameState.players[seat]?.color ??
          "yellow";
        return {
          color: palette[color],
          info: player.place
            ? `${COLOR_LABELS[color]} · ${ordinal(player.place)}`
            : COLOR_LABELS[color],
          active: player.userId === snapshot.currentTurn,
          secondsLeft,
        };
      }}
      actions={[
        { label: "Caméra", icon: Camera, panel },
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
        news ? (
          <Announcement>{news}</Announcement>
        ) : (
          dice >= 1 && <Announcement>Dé : {dice}</Announcement>
        )
      }
      end={
        snapshot.phase === "finished"
          ? {
              title: !winner
                ? "Partie terminée"
                : winner.userId === viewerUserId
                  ? "Bien joué !"
                  : myPlace > 0
                    ? `Tu es ${ordinal(myPlace)}`
                  : `${winner.name} gagne`,
              text:
                winner &&
                (winner.pieces.every(
                  ({ position }) => position === finishedPosition,
                )
                  ? winner.userId === viewerUserId
                    ? "Tes quatre pions sont arrivés."
                    : "Ses quatre pions sont arrivés."
                  : "Les autres joueurs sont partis."),
            }
          : null
      }
      bottom={
        !isMyTurn ? (
          <TurnMessage>{current?.name ?? "L’adversaire"} joue…</TurnMessage>
        ) : dice === 0 ? (
          <BigButton onClick={handleRollDice}>Lancer le dé</BigButton>
        ) : movablePieceIndexes.size > 0 ? (
          <MoveSelector
            gameState={gameState}
            onSelectPiece={handlePieceIndexSelect}
          />
        ) : (
          <TurnMessage>Aucun coup possible…</TurnMessage>
        )
      }
    >
      <Canvas {...LUDO_CANVAS_PROPS}>
        <LudoScene playerCount={gameState.playerCount} />
        {/* The dice and the texts load later: without this the whole canvas
            would be unmounted, then lost. */}
        <Suspense fallback={null}>
          <LudoBoard
            ref={boardRef}
            gameState={gameState}
            onPieceClick={handlePieceClick}
            onDiceResult={handleDiceResult}
            onDiceClick={handleRollDice}
          />
        </Suspense>
        <FrameCamera {...ludoFraming(gameState.playerCount)} />
        {rig}
      </Canvas>
    </OnlineFrame>
  );
}

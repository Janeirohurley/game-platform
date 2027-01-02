"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Room } from "@colyseus/sdk";

import type {
  GamePiece,
  GameState,
  Player as BoardPlayer,
} from "@/games/ludo/types/game";
import { Announcement } from "@/components/game-frame/game-frame";
import { useEndSeen } from "@/components/game-frame/mood";
import { useAnnouncement } from "@/components/game-frame/use-announcement";
import { OnlineFrame } from "@/components/realtime/match";
import { useMatch } from "@/components/realtime/match/match-context";
import { useTurnSeconds } from "@/lib/realtime/use-turn-countdown";
import { isPaid, ofName } from "@/lib/games/paid";
import { ordinal } from "@/lib/games/stake";
import { playNow, SOUNDS } from "@/lib/game-sounds";
import type { LudoPlayerView } from "@/lib/realtime/types";

import { unpackThrow, type PackedThrow } from "../components/dice-physics";
import { powerAfter } from "../components/dice-hold";
import { LudoFrame } from "../components/ludo-frame";
import { finishedPositionFor } from "../data/boardPositions";
import {
  DEFAULT_PLAYER_COUNT,
  isLudoColor,
  MAX_PLAYER_COUNT,
  type LudoColor,
  type LudoVariant,
} from "../data/track";
import { COLOR_LABELS } from "../data/boardTheme";
import { useLudoShow } from "../use-ludo-show";
import { useLudoView, type LudoCard } from "../use-ludo-view";
import { getTrack } from "../utils/positionUtils";
import { legalMoves } from "../utils/rules";

/** An intent without an answer may be sent again after this. */
const ANSWER_MS = 2_500;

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
  variant: LudoVariant;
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
 *   - mirrors `snapshot` into the `GameState` shape the board
 *     already consumes,
 *   - sends *intents* only (`rollDice`, `movePiece`),
 *   - never computes rules locally — the server decides everything.
 */
export function OnlineLudoPlay({
  room,
  snapshot,
  viewerUserId,
}: OnlineLudoPlayProps) {
  const [news, say] = useAnnouncement();

  const { connection, lobby } = useMatch();

  const [card, setCard] = useState<LudoCard>(null);
  /** The player whose only move the server just played. */
  const [forced, setForced] = useState<string | null>(null);
  /** The state of the game when the last intent left. */
  const [sent, setSent] = useState<string | null>(null);

  // Latest roster, so a notice can name who did what without making the
  // subscription below re-run on every state patch.
  const snapshotRef = useRef(snapshot);
  useEffect(() => {
    snapshotRef.current = snapshot;
  }, [snapshot]);

  const isMyTurn = snapshot.currentTurn === viewerUserId;
  const dice = snapshot.diceValue;
  const { variant } = snapshot;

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
    MAX_PLAYER_COUNT,
    Math.max(2, Math.trunc(snapshot.targetPlayers) || DEFAULT_PLAYER_COUNT),
  );
  const finishedPosition = finishedPositionFor(playerCount);

  // Which of my pieces can legally move, according to the SERVER state.
  // This is display filtering only — the server re-validates every move.
  const movablePieceIndexes = useMemo(() => {
    if (!isMyTurn || dice < 1 || dice > 6) return new Set<number>();
    const me = snapshot.players.find((player) => player.userId === viewerUserId);
    if (!me) return new Set<number>();
    const seated = snapshot.players.map(({ color, pieces }) => ({
      color: color as LudoColor,
      pieces,
    }));
    return new Set(
      legalMoves(playerCount, me.color as LudoColor, me.pieces, dice, seated, variant).map(
        ({ pieceIndex }) => pieceIndex,
      ),
    );
  }, [isMyTurn, dice, snapshot.players, viewerUserId, playerCount, variant]);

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
        jailedBy: isLudoColor(piece.jailedBy ?? "") ? (piece.jailedBy as LudoColor) : undefined,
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

  const show = useLudoShow(
    gameState.players,
    finishedPosition,
    gameState.diceValue,
  );
  const { throwDice, shakeDice } = show;

  // Everything the room tells about the game. Arrivals and departures
  // belong to the table: see `MatchScreen`.
  useEffect(() => {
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
        /** Null: the die leans, the throw does not count. */
        value: number | null;
        playable?: number;
        passes?: boolean;
        throw?: PackedThrow;
      }) => {
        setSent(null);
        setForced(null);
        throwDice({
          player: message.userId,
          value: message.value,
          nothing: message.value !== null && message.playable === 0,
          passes: message.passes,
          thrown: message.throw && unpackThrow(message.throw),
        });
      },
    );

    const offShakes = room.onMessage(
      "diceShakes",
      ({ userId, on }: { userId: string; on: boolean }) => {
        const since = performance.now();
        shakeDice(
          on ? { player: userId, power: () => powerAfter(performance.now() - since) } : null,
        );
      },
    );

    const offAuto = room.onMessage(
      "autoMoved",
      (message: { userId: string }) => setForced(message.userId),
    );

    const offArrived = room.onMessage(
      "playerArrived",
      (message: { userId: string; name: string; place: number }) => {
        playNow(message.userId === viewerUserId ? SOUNDS.match : SOUNDS.home(4));
        say(
          `${message.userId === viewerUserId ? "Tu es" : `${message.name} est`} ${ordinal(message.place)} ! On joue pour la place suivante.`,
        );
      },
    );

    return () => {
      offDice();
      offShakes();
      offAuto();
      offArrived();
    };
  }, [room, viewerUserId, say, throwDice, shakeDice]);

  // Twice the same intent on the same state is one too many.
  const position = `${snapshot.currentTurn}|${dice}|${Object.values(show.seen).join()}`;
  const waitingAnswer = sent === position;
  useEffect(() => {
    if (sent === null) return;
    const timer = window.setTimeout(() => setSent(null), ANSWER_MS);
    return () => window.clearTimeout(timer);
  }, [sent]);

  const handleRollDice = useCallback((power: number) => {
    if (!isMyTurn || dice !== 0 || waitingAnswer) return shakeDice(null);
    setSent(position);
    room.send("rollDice", { power });
  }, [room, isMyTurn, dice, waitingAnswer, position, shakeDice]);

  /** The others see the die shake too. */
  const handleHold = useCallback((power: (() => number) | null) => {
    shakeDice(power && { player: viewerUserId, power });
    room.send("diceShakes", { on: power !== null });
  }, [room, viewerUserId, shakeDice]);

  const handlePieceIndexSelect = useCallback(
    (pieceIndex: number) => {
      if (!isMyTurn) return;
      if (!movablePieceIndexes.has(pieceIndex) || waitingAnswer) return;
      setSent(position);
      room.send("movePiece", { pieceIndex });
    },
    [room, isMyTurn, movablePieceIndexes, waitingAnswer, position],
  );

  const winner = snapshot.players.find(
    (player) => player.userId === snapshot.winnerUserId,
  );

  const myPlace =
    snapshot.players.find(({ userId }) => userId === viewerUserId)?.place ?? 0;

  const secondsLeft = useTurnSeconds(
    snapshot.turnDurationMs,
    `${snapshot.currentTurn}-${snapshot.turnDeadline}`,
  );
  const viewer = snapshot.players.find(({ userId }) => userId === viewerUserId);
  // Cut off, an intent would be lost: nothing can be pressed until the return.
  const linked =
    connection.status === "connected" || connection.status === "degraded";

  const view = useLudoView({
    players: gameState.players,
    current: gameState.players.find(({ id }) => id === snapshot.currentTurn),
    dice: gameState.diceValue,
    playerCount,
    variant,
    phase: gameState.gamePhase,
    show,
    who: ({ id }) => (id === viewerUserId ? "mine" : "theirs"),
    isMe: ({ id }) => id === viewerUserId,
    byName: true,
    watching: !viewer || myPlace > 0,
    hints: lobby.hints !== "non" && !isPaid(lobby.stake),
    forced,
    canAct: isMyTurn && linked && !waitingAnswer,
    card,
    onCard: setCard,
    places: Object.fromEntries(
      snapshot.players.map(({ userId, place }) => [userId, place ?? 0]),
    ),
    secondsLeft,
    secondsTotal: snapshot.turnDurationMs / 1_000 || undefined,
    onRoll: handleRollDice,
    onHold: handleHold,
    onMove: handlePieceIndexSelect,
  });

  const seen = useEndSeen(snapshot.phase === "finished" && !show.busy);
  const winnerView = gameState.players.find(
    ({ id }) => id === snapshot.winnerUserId,
  );

  return (
    <OnlineFrame
      frame={LudoFrame}
      playerDetails={(player, seat) => {
        const found =
          gameState.players.find(({ id }) => id === player.userId) ??
          gameState.players[seat];
        if (!found) return { color: "#ffd54a" };
        return {
          ...view.seat(found),
          info:
            gameState.gamePhase === "setup" ? COLOR_LABELS[found.color] : undefined,
        };
      }}
      actions={view.actions}
      announcement={news && <Announcement>{news}</Announcement>}
      card={view.card}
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
              image: winnerView && view.winnerImage(winnerView),
              text: (
                <>
                  {winner &&
                    (winner.pieces.every(
                      ({ position }) => position === finishedPosition,
                    )
                      ? winner.userId === viewerUserId
                        ? "Tes 4 pions sont arrivés."
                        : `Les 4 pions ${ofName(winner.name)} sont arrivés.`
                      : "Les autres joueurs sont partis.")}
                  {/* The window of a paid match has its own list. */}
                  {!isPaid(lobby.stake) && view.standings}
                </>
              ),
              wait: !seen,
              mood: view.endMood(
                !viewer || winner?.userId === viewerUserId ? "won" : "lost",
              ),
            }
          : null
      }
    >
      {view.board}
    </OnlineFrame>
  );
}

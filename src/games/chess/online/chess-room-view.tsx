"use client";

import { useEffect, useRef, useState } from "react";
import { RotateCw } from "lucide-react";
import type { Room } from "@colyseus/sdk";

import {
  Announcement,
  TurnMessage,
} from "@/components/game-frame/game-frame";
import { OnlineFrame } from "@/components/realtime/match";

import { ChessStage } from "../chess-stage";
import { END_REASONS, SIDES, takenPieces } from "../labels";
import { PromotionDialog } from "../local/promotion-dialog";
import type { ChessScene } from "../three/chess-scene";
import type { ChessSnapshot } from "../types";
import { CHESS_START_FEN, useOnlineChess } from "./use-online-chess";

/**
 * Online 3D board. The room owns the game: this view mirrors its FEN,
 * forwards move intents and animates only the moves the server accepted.
 * Local chess.js calls exist to highlight squares, never to decide.
 */
export function ChessRoomView({
  room,
  viewerUserId,
}: {
  room: Room;
  viewerUserId: string;
}) {
  const scene = useRef<ChessScene | null>(null);
  const [ready, setReady] = useState(false);
  const [snapshot, setSnapshot] = useState<ChessSnapshot | null>(null);
  const [promoting, setPromoting] = useState(false);

  const {
    fen,
    started,
    turnColor,
    viewerColor,
    canPlay,
    labels,
    history,
    turnSecondsLeft,
    outcome,
    outcomeReason,
    winnerColor,
    lastMoveEvent,
    sendMove,
  } = useOnlineChess(room, viewerUserId);
  const over = outcome !== "playing";

  // The board waits with everyone; the match puts it on the side of the
  // player, with the position of the room (also after a reconnection).
  const seated = useRef<string | null>(null);
  useEffect(() => {
    if (!ready) return;
    const seat = `${room.sessionId}-${started}`;
    if (seated.current !== seat) {
      seated.current = seat;
      scene.current?.startOnline(
        started ? viewerColor : null,
        (started && fen) || CHESS_START_FEN,
      );
    } else if (started) {
      scene.current?.setOnlineColor(viewerColor);
    }
  }, [ready, room, started, viewerColor, fen]);

  useEffect(() => {
    if (ready) scene.current?.setOnlineFinished(over || !started);
  }, [over, ready, started]);

  // Only the server's `moveApplied` drives animation: applying an intent
  // locally would show a move the room might still refuse.
  useEffect(() => {
    if (lastMoveEvent) scene.current?.applyRemoteMove(lastMoveEvent.move);
  }, [lastMoveEvent]);

  // Safety net: if a frame was missed, adopt the authoritative FEN once
  // things settle. Normal moves already match, so this is a no-op.
  useEffect(() => {
    if (!ready || !started || !fen) return;
    const timer = window.setTimeout(() => {
      if (scene.current && scene.current.getFen() !== fen) {
        scene.current.applyPosition(fen);
      }
    }, 900);
    return () => window.clearTimeout(timer);
  }, [fen, ready, started]);

  useEffect(
    () =>
      room.onMessage("moveRejected", () =>
        scene.current?.clearPendingIntent(),
      ),
    [room],
  );

  return (
    <OnlineFrame
      playerDetails={(_, seat) => {
        const side = seat === 0 ? "w" : "b";
        return {
          color: SIDES[side].color,
          info: [
            SIDES[side].name,
            snapshot && takenPieces(side, snapshot.capturedBy[side]),
          ]
            .filter(Boolean)
            .join(" "),
          active: turnColor === side,
          secondsLeft: turnSecondsLeft || null,
        };
      }}
      actions={[
        {
          label: "Tourner l’échiquier",
          icon: RotateCw,
          onClick: () => scene.current?.flipView(),
        },
      ]}
      end={
        over
          ? {
              title: !winnerColor
                ? "Partie nulle"
                : winnerColor === viewerColor
                  ? "Bien joué !"
                  : `${labels[winnerColor]} gagne`,
              text: END_REASONS[outcomeReason],
            }
          : null
      }
      announcement={
        snapshot?.inCheck ? (
          <Announcement>Échec !</Announcement>
        ) : (
          history.length > 0 && (
            <Announcement>
              Derniers coups : {history.slice(-4).join(" ")}
            </Announcement>
          )
        )
      }
      bottom={
        <TurnMessage
          hint={
            viewerColor
              ? "Glisse pour tourner, molette pour zoomer, clique une pièce pour voir ses coups."
              : undefined
          }
        >
          {canPlay ? "À toi de jouer" : `Au tour de ${labels[turnColor]}`}
        </TurnMessage>
      }
      card={
        promoting && (
          <PromotionDialog
            color={viewerColor ?? turnColor}
            onPick={(piece) => {
              setPromoting(false);
              scene.current?.resolvePromotion(piece);
            }}
            onCancel={() => {
              setPromoting(false);
              scene.current?.cancelPromotion();
            }}
          />
        )
      }
    >
      <ChessStage
        sceneRef={scene}
        onReady={() => setReady(true)}
        onSnapshot={setSnapshot}
        onPromotion={() => setPromoting(true)}
        onMoveIntent={sendMove}
      />
    </OnlineFrame>
  );
}

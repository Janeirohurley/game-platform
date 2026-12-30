"use client";

import { useEffect, useRef, useState } from "react";
import { Settings2 } from "lucide-react";
import type { Room } from "@colyseus/sdk";

import { Announcement } from "@/components/game-frame/game-frame";
import { RulesIcon } from "@/components/game-frame/wooden-frame";
import { OnlineFrame } from "@/components/realtime/match";
import { useMatch } from "@/components/realtime/match/match-context";

import { ChessStage } from "../chess-stage";
import {
  FlipIcon,
  HowToPlay,
  PromotionCard,
  Taken,
  ViewCard,
  winnerImage,
} from "../components/cards";
import { ChessFrame } from "../components/chess-frame";
import { END_REASONS, otherSide, SIDES, turnMessage } from "../labels";
import { useChessMatch } from "../use-chess-match";
import { In3D, useChessView } from "../view-choice";
import { CHESS_START_FEN, useOnlineChess } from "./use-online-chess";

/**
 * Online board. The room owns the game: this view mirrors its position,
 * forwards move intents and shows only the moves the server accepted.
 * Local chess.js calls exist to highlight squares, never to decide.
 */
export function ChessRoomView({
  room,
  viewerUserId,
}: {
  room: Room;
  viewerUserId: string;
}) {
  const { match, view } = useChessMatch();
  const { in3D, failed, onFail, choice, actions } = useChessView();
  const { connection } = useMatch();
  const [card, setCard] = useState<"rules" | "view" | null>(null);

  const {
    fen,
    started,
    turnColor,
    viewerColor,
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
  const moves = history.join(" ");
  // Cut off, a move would be lost: nothing can be chosen until the return.
  const linked =
    connection.status === "connected" || connection.status === "degraded";

  useEffect(() => match.setSender(sendMove), [match, sendMove]);

  // The board waits with everyone; the match puts it on the side of the
  // player, with the position of the room (also after a reconnection).
  const seated = useRef<string | null>(null);
  useEffect(() => {
    const seat = `${room.sessionId}-${started}`;
    if (seated.current !== seat) {
      seated.current = seat;
      match.startOnline(
        started ? viewerColor : null,
        (started && fen) || CHESS_START_FEN,
        started ? moves.split(" ").filter(Boolean) : [],
      );
    } else if (started) {
      match.setOnlineColor(viewerColor);
    }
  }, [match, room, started, viewerColor, fen, moves]);

  useEffect(
    () => match.setLocked(over || !started || !linked),
    [match, over, started, linked],
  );

  // Only the server's `moveApplied` moves a piece: playing an intent
  // locally would show a move the room might still refuse.
  useEffect(() => {
    if (lastMoveEvent) match.applyRemoteMove(lastMoveEvent.move);
  }, [match, lastMoveEvent]);

  // Safety net: if a message was missed, adopt the position of the room once
  // things settle. Normal moves already match, so this is a no-op.
  useEffect(() => {
    if (!started || !fen) return;
    const timer = window.setTimeout(() => {
      if (match.getFen() !== fen) {
        match.applyPosition(fen, moves.split(" ").filter(Boolean));
      }
    }, 900);
    return () => window.clearTimeout(timer);
  }, [match, fen, moves, started]);

  useEffect(
    () => room.onMessage("moveRejected", () => match.clearPendingIntent()),
    [match, room],
  );

  const { snapshot } = view;
  const nameOf = (side: "w" | "b") =>
    side === viewerColor ? "Toi" : labels[side];

  return (
    <In3D value={in3D}>
      <OnlineFrame
        frame={ChessFrame}
        playerDetails={(_, seat) => {
          const side = seat === 0 ? "w" : "b";
          const playing = started && !over;
          return {
            side: side === "w" ? "white" : "black",
            near: side === view.side,
            color: SIDES[side].color,
            info: SIDES[side].name,
            board: <Taken side={side} snapshot={snapshot} />,
            active: playing && turnColor === side,
            secondsLeft: turnSecondsLeft || null,
            message:
              playing && turnColor === side && snapshot.turn === side
                ? turnMessage(view, {
                    who:
                      viewerColor === null
                        ? "watched"
                        : side === viewerColor
                          ? "mine"
                          : "theirs",
                    name: labels[side],
                    rival:
                      viewerColor === null
                        ? SIDES[otherSide(side)].name
                        : nameOf(otherSide(side)),
                  })
                : undefined,
          };
        }}
        actions={[
          ...actions,
          {
            label: "Tourner l’échiquier",
            icon: FlipIcon,
            onClick: () => match.flipView(),
          },
          {
            label: "Comment jouer",
            icon: RulesIcon,
            onClick: () => setCard("rules"),
          },
          { label: "La vue", icon: Settings2, onClick: () => setCard("view") },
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
                image: winnerImage(winnerColor),
                // The mate is seen first. A lost clock has nothing to show.
                wait: snapshot.isGameOver && !view.ended,
              }
            : null
        }
        announcement={
          failed && (
            <Announcement>La 3D ne marche pas ici : voici la vue d’en haut.</Announcement>
          )
        }
        card={
          view.promoting ? (
            <PromotionCard
              color={viewerColor ?? turnColor}
              onPick={(piece) => match.resolvePromotion(piece)}
              onCancel={() => match.cancelPromotion()}
            />
          ) : card === "rules" ? (
            <HowToPlay in3D={in3D} onClose={() => setCard(null)} />
          ) : (
            card === "view" && (
              <ViewCard onClose={() => setCard(null)}>{choice}</ViewCard>
            )
          )
        }
      >
        <ChessStage
          view={view}
          watching={viewerColor === null}
          in3D={in3D}
          onFail={onFail}
          onTouch={(square) => match.touch(square)}
        />
      </OnlineFrame>
    </In3D>
  );
}

"use client";

import { useCallback, useRef, useState } from "react";
import { Settings2 } from "lucide-react";
import type { Room } from "@colyseus/sdk";

import { RulesIcon } from "@/components/game-frame/wooden-frame";
import { OnlineFrame } from "@/components/realtime/match";
import { useMatch } from "@/components/realtime/match/match-context";

import { endImage, EndText, HandCard, HowToPlay } from "../components/cards";
import { Commands, useLeftHand, useMouseScreen } from "../components/commands";
import { RallyCourt, type Notice } from "../components/rally-court";
import { RallyBoard, RallyFrame } from "../components/rally-frame";
import { TARGET_SCORE } from "../engine/constants";
import { pointReason, RALLY_COLORS } from "../labels";
import { useControls } from "../use-controls";
import { useOnlineRally } from "./use-online-rally";

interface RallyRoomViewProps {
  room: Room;
  viewerUserId: string;
}

/**
 * Online Rally.
 *
 * The server runs the one simulation; this streams paddle intent and
 * draws the world it publishes. The far player's side is mirrored for
 * whoever plays it, so both people see their own paddle nearest them.
 */
export function RallyRoomView({
  room,
  viewerUserId,
}: RallyRoomViewProps) {
  const {
    read,
    effects,
    settled,
    side,
    matchState,
    scores,
    rally,
    best,
    mustServe,
    canServe,
    names,
    server: serverSide,
    winnerUserId,
    lastPoint,
    aim,
    nudge,
    setPower,
    serve,
  } = useOnlineRally(room, viewerUserId);

  const { lobby } = useMatch();
  const court = useRef<HTMLDivElement>(null);
  const cursor = useRef<HTMLSpanElement>(null);
  const [card, setCard] = useState<"rules" | "hand" | null>(null);
  const mouse = useMouseScreen();
  const { leftHanded } = useLeftHand();

  // Side 1 sits at the far end: flip its input and its camera so the
  // player still steers "their" paddle with the same gesture.
  const flip = side === 1 ? -1 : 1;
  const controls = useControls({
    court,
    effects,
    mustServe: canServe,
    serve,
    setPower,
    aim: useCallback((x: number) => aim(x * flip), [aim, flip]),
    nudge: useCallback((dx: number) => nudge(dx * flip), [nudge, flip]),
  });

  const over = matchState === "over";
  const forfeit = Math.max(...scores) < TARGET_SCORE;
  // The near side is always drawn first, in red, whoever plays it.
  // Before the start the seats tell the sides.
  const seat = [...lobby.players]
    .sort((a, b) => a.seat - b.seat)
    .findIndex(({ userId }) => userId === viewerUserId);
  const near = (side ?? seat) === 1 ? 1 : 0;
  const far = near === 0 ? 1 : 0;
  const server = matchState === "ready" ? serverSide : null;
  const board = [scores[near], scores[far]] as const;

  const falling = lastPoint !== null && (matchState === "point" || (over && !settled));
  const notice: Notice | null = falling
    ? {
        title:
          lastPoint.side === side
            ? "Point pour toi !"
            : `Point pour ${names[lastPoint.side]}`,
        text: pointReason(lastPoint.reason),
        point: true,
        lost: side !== null && lastPoint.side !== side,
        score: `${board[0]} à ${board[1]}`,
      }
    : mustServe
      ? { title: "À toi de servir", text: "Place ta raquette d’abord" }
      : server !== null
        ? { title: `${names[server]} va servir`, text: "Prépare-toi" }
        : null;

  const close = () => setCard(null);
  const playing = matchState !== "intro";

  return (
    <RallyBoard
      value={{
        scores: board,
        line: !playing
          ? null
          : matchState === "playing" && rally > 0
            ? `Échange ${rally}`
            : `Record ${best}`,
        leftHanded,
      }}
    >
      <OnlineFrame
        frame={RallyFrame}
        playerDetails={(player, seat) => {
          const which = seat === 0 ? 0 : 1;
          return {
            color: RALLY_COLORS[which === near ? 0 : 1],
            info: which === near ? "Rouge" : "Vert",
            active: server === which,
            near: which === near,
          };
        }}
        actions={[
          { label: "Comment jouer", icon: RulesIcon, onClick: () => setCard("rules") },
          // Before the start, « Réglages » opens those of the table.
          ...(!mouse && side !== null && playing && !over
            ? [{ label: "Réglages", icon: Settings2, onClick: () => setCard("hand") }]
            : []),
        ]}
        card={
          card === "rules" ? (
            <HowToPlay onClose={close} />
          ) : (
            card === "hand" && <HandCard onClose={close} />
          )
        }
        end={
          over
            ? {
                title:
                  winnerUserId === ""
                    ? "Partie terminée"
                    : winnerUserId === viewerUserId
                      ? "Bien joué !"
                      : `${lobby.players.find(({ userId }) => userId === winnerUserId)?.name ?? "L’adversaire"} gagne`,
                text: <EndText scores={board} best={best} forfeit={forfeit} />,
                image: endImage(
                  side === null ? board[0] > board[1] : winnerUserId === viewerUserId,
                ),
                wait: !settled,
              }
            : null
        }
        bottom={
          side !== null && (
            <Commands
              controls={controls}
              cursor={cursor}
              mustServe={mustServe}
              quiet={falling}
              onServe={serve}
            />
          )
        }
      >
        <RallyCourt
          court={court}
          cursor={cursor}
          effects={effects}
          read={read}
          flip={flip}
          notice={notice}
        />
      </OnlineFrame>
    </RallyBoard>
  );
}

"use client";

import { useState } from "react";
import type { Room } from "@colyseus/sdk";

import { TurnMessage } from "@/components/game-frame/game-frame";
import { OnlineFrame } from "@/components/realtime/match";

import { ConsoleFit } from "../components/console/console-fit";
import { TetrisConsole } from "../components/console/tetris-console";
import { MiniBoard } from "./mini-board";
import { ordinal, rankPlayers, viewToGame } from "./tetris-view";
import { useConsoleInput } from "./use-console-input";
import { useOnlineTetris } from "./use-online-tetris";

/** Une couleur de pion par place, jusqu'à dix. */
const PLAYER_COLORS = [
  "#4d59ee",
  "#e0453a",
  "#f0b429",
  "#23a55a",
  "#b04ad8",
  "#f07a2a",
  "#2ab3c9",
  "#e86aa5",
  "#8a5230",
  "#8a93a8",
];

/** `best` hors d'atteinte : la console n'affiche jamais « Max » en ligne. */
const NO_RECORD = Number.MAX_SAFE_INTEGER;

/**
 * Tetris en ligne : chacun joue SON plateau (même suite de pièces pour
 * tous), le dernier en vie gagne. La console du mode local affiche le
 * plateau du joueur ; ceux des adversaires sont dans leur étiquette.
 *
 * Qui ne joue pas (spectateur, éliminé) touche un adversaire pour le suivre
 * en grand.
 */
export function TetrisRoomView({
  room,
  viewerUserId,
}: {
  room: Room;
  viewerUserId: string;
}) {
  const { room: view, me, canPlay, send } = useOnlineTetris(room, viewerUserId);
  const { pressed, dropped, handleKey } = useConsoleInput(canPlay, send);
  const [followedId, setFollowedId] = useState<string | null>(null);

  const ranking = rankPlayers(view.players);
  const alive = ranking.filter((player) => player.status === "playing");
  const followed = canPlay
    ? me
    : (view.players.find(({ userId }) => userId === followedId) ??
      me ??
      ranking[0]);
  const nameOf = (userId: string, name: string) =>
    userId === viewerUserId ? "Toi" : name;
  const winner = ranking.find(({ userId }) => userId === view.winnerUserId);
  const running = view.phase === "playing";

  return (
    <OnlineFrame
      playerDetails={(player, seat) => {
        const state = view.players.find(
          ({ userId }) => userId === player.userId,
        );
        const mine = player.userId === viewerUserId;
        const out = state?.status === "over";
        const place = out
          ? state.place
          : ranking.findIndex(({ userId }) => userId === player.userId) + 1;

        return {
          color: PLAYER_COLORS[seat % PLAYER_COLORS.length],
          info:
            state && view.phase !== "waiting" && view.phase !== "ready"
              ? `${ordinal(place)} · ${state.score}`
              : undefined,
          board: state && !(mine && canPlay) && (
            <MiniBoard player={state} dimmed={out} />
          ),
          onFollow:
            running && !canPlay
              ? () => setFollowedId(player.userId)
              : undefined,
          followed: running && !canPlay && followed?.userId === player.userId,
        };
      }}
      end={
        view.phase === "finished"
          ? {
              title: !winner
                ? "Égalité"
                : winner.userId === viewerUserId
                  ? "Bien joué !"
                  : `${winner.name} gagne`,
              text: (
                <ol className="flex max-h-[30dvh] flex-col gap-1.5 overflow-y-auto text-left text-[#14102b]">
                  {ranking.map((player, index) => (
                    <li key={player.userId} className="flex gap-3">
                      <span className="w-8 shrink-0">
                        {ordinal(player.place || index + 1)}
                      </span>
                      <span className="min-w-0 flex-1 truncate font-semibold">
                        {nameOf(player.userId, player.name)}
                      </span>
                      <span className="tabular-nums">{player.score}</span>
                    </li>
                  ))}
                </ol>
              ),
            }
          : null
      }
      bottom={
        canPlay ? (
          <TurnMessage hint="Flèches pour bouger et tourner, Espace pour lâcher.">
            {alive.length > 1
              ? `Encore ${alive.length} en jeu`
              : "Tu es le dernier en jeu"}
          </TurnMessage>
        ) : me?.status === "over" ? (
          <TurnMessage>
            Éliminé, {ordinal(me.place)} place. Touche un joueur pour le
            suivre.
          </TurnMessage>
        ) : (
          <TurnMessage>
            {followed ? `Tu suis ${followed.name}` : "Touche un joueur"}
          </TurnMessage>
        )
      }
    >
      <ConsoleFit>
        <TetrisConsole
          game={viewToGame(followed)}
          paused={false}
          best={NO_RECORD}
          soundOn={false}
          pressed={pressed}
          dropped={dropped}
          onKey={handleKey}
        />
      </ConsoleFit>
    </OnlineFrame>
  );
}

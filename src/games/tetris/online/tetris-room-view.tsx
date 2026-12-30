"use client";

import { useMemo, useState, type ComponentProps } from "react";
import { Settings2 } from "lucide-react";
import type { Room } from "@colyseus/sdk";

import { PanelButton } from "@/components/game-frame/game-frame";
import { useDesk } from "@/components/game-frame/use-desk";
import { RulesIcon } from "@/components/game-frame/wooden-frame";
import { OnlineFrame } from "@/components/realtime/match";
import { useMatch } from "@/components/realtime/match/match-context";
import { whole } from "@/lib/games/paid";
import { cn } from "cn";

import { HowToPlay } from "../components/cards";
import { TetrisConsole } from "../components/console/tetris-console";
import { useLeftHand } from "../components/screen";
import { TetrisFrame } from "../components/tetris-frame";
import styles from "../components/tetris.module.css";
import { MiniBoard } from "./mini-board";
import { ordinal, rankPlayers, viewToGame } from "./tetris-view";
import type { TetrisPlayerView } from "./types";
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

/**
 * Tetris en ligne : chacun joue SON plateau (même suite de pièces pour
 * tous), le dernier en vie gagne. La console du mode local affiche le
 * plateau du joueur ; ceux des adversaires sont à côté, en petit.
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
  const { connection } = useMatch();
  const [followedId, setFollowedId] = useState<string | null>(null);
  const [rules, setRules] = useState(false);
  const desk = useDesk();
  const { leftHanded, label, toggle } = useLeftHand();

  const ranking = rankPlayers(view.players);
  const alive = ranking.filter((player) => player.status === "playing");
  const running = view.phase === "playing";
  // Sans choix, on regarde le premier.
  const followed = canPlay
    ? me
    : (view.players.find(({ userId }) => userId === followedId) ??
      (running || view.phase === "finished" ? ranking[0] : me));
  const nameOf = (userId: string, name: string) =>
    userId === viewerUserId ? "Toi" : name;
  const winner = ranking.find(({ userId }) => userId === view.winnerUserId);
  const out = me?.status === "over";
  const watching =
    followed && followed !== me ? `Tu regardes ${followed.name}. ` : "";

  return (
    <OnlineFrame
      frame={TetrisFrame}
      playerDetails={(player, seat) => {
        const state = view.players.find(
          ({ userId }) => userId === player.userId,
        );
        const mine = player.userId === viewerUserId;
        const fallen = state?.status === "over";
        const place = fallen
          ? state.place
          : ranking.findIndex(({ userId }) => userId === player.userId) + 1;

        return {
          color: PLAYER_COLORS[seat % PLAYER_COLORS.length],
          near: mine,
          info:
            state && (running || view.phase === "finished")
              ? mine
                ? `${ordinal(place)} sur ${view.players.length}`
                : `${ordinal(place)} · ${whole(state.score)}`
              : undefined,
          board: state && <MiniBoard player={state} dimmed={fallen} />,
          onFollow:
            running && !canPlay
              ? () => setFollowedId(player.userId)
              : undefined,
          followed: running && !canPlay && followed?.userId === player.userId,
        };
      }}
      actions={[
        { label: "Comment jouer", icon: RulesIcon, onClick: () => setRules(true) },
        ...(canPlay && !desk
          ? [
              {
                label: "Réglages",
                icon: Settings2,
                panel: (
                  <PanelButton wide onClick={toggle}>
                    {label}
                  </PanelButton>
                ),
              },
            ]
          : []),
      ]}
      card={rules && <HowToPlay online onClose={() => setRules(false)} />}
      end={
        view.phase === "finished"
          ? {
              title: !winner
                ? "Égalité"
                : winner.userId === viewerUserId
                  ? "Bien joué !"
                  : `${winner.name} gagne`,
              text: (
                <ol className={styles.classement}>
                  {ranking.map((player, index) => (
                    <li
                      key={player.userId}
                      className={cn(
                        player.userId === viewerUserId && styles.classementMoi,
                      )}
                    >
                      <b>{ordinal(player.place || index + 1)}</b>
                      <span>{nameOf(player.userId, player.name)}</span>
                      {whole(player.score)}
                    </li>
                  ))}
                </ol>
              ),
            }
          : null
      }
      bottom={
        canPlay ? (
          desk && (
            <div className={styles.message}>
              <p>
                {alive.length > 1
                  ? `Encore ${alive.length} en jeu`
                  : "Tu es le dernier en jeu"}
              </p>
            </div>
          )
        ) : (
          <div role="status" className={styles.message}>
            <strong>
              {out
                ? desk
                  ? "Éliminé."
                  : `Tu finis ${ordinal(me.place)}`
                : watching || "Touche un joueur"}
            </strong>
            <p>
              {out && watching}
              {alive.length > 1 && "Touche un autre joueur pour le suivre."}
            </p>
          </div>
        )
      }
    >
      <PlayerConsole
        player={followed}
        // Après une coupure, on ne compare pas avec ce qu'on voyait avant.
        who={`${followed?.userId}:${connection.status}`}
        pressed={pressed}
        dropped={dropped}
        onKey={handleKey}
        disabled={!canPlay}
        leftHanded={leftHanded}
      />
    </OnlineFrame>
  );
}

/** La console compare chaque vue à la précédente : la même tant que rien n'arrive. */
function PlayerConsole({
  player,
  ...rest
}: { player: TetrisPlayerView | undefined } & Omit<
  ComponentProps<typeof TetrisConsole>,
  "game"
>) {
  const game = useMemo(() => viewToGame(player), [player]);
  return <TetrisConsole game={game} {...rest} />;
}

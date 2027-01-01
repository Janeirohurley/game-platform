"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import type { Room } from "@colyseus/sdk";

import { CardButton, FrameCard } from "@/components/game-frame/frame-card";
import { CARD_SIZE, RulesIcon } from "@/components/game-frame/wooden-frame";
import { OnlineFrame } from "@/components/realtime/match";
import { useMatch } from "@/components/realtime/match/match-context";
import { isPaid, ofName } from "@/lib/games/paid";

import { IkibuguzoBoard } from "../components/board";
import {
  HowToPlay,
  Knob,
  RulesChoices,
  RulesTable,
  Score,
  DeviceSettings,
} from "../components/cards";
import { FrameInfo, IkibuguzoFrame } from "../components/frame";
import { Gestures } from "../components/gestures";
import { matchEnd, type Side } from "../engine";
import { countOf, endTexts, pebbles, prepMessage, turnMessage, type Names } from "../labels";
import { useSettings } from "../settings";
import { OnlineIkibuguzo } from "./online-game";

/** Online board: the room decides, this view shows it and sends the choices. */
export function IkibuguzoRoomView({
  room,
  viewerUserId,
}: {
  room: Room;
  viewerUserId: string;
}) {
  const [game] = useState(() => new OnlineIkibuguzo());
  const view = useSyncExternalStore(game.subscribe, game.view, game.view);
  const live = useSyncExternalStore(game.subscribe, game.live, game.live);
  const settings = useSettings();
  const { connection, lobby, role, leave } = useMatch();
  const paid = isPaid(lobby.stake);
  const [card, setCard] = useState<"how" | null>(null);
  /** The rules whose window was put away, to talk about them. */
  const [talking, setTalking] = useState<string | null>(null);
  /** Nothing to talk with at this table. */
  const silent = lobby.off.includes("chat") && lobby.off.includes("voice");

  const linked =
    connection.status === "connected" || connection.status === "degraded";
  useEffect(() => game.connect(room, viewerUserId), [game, room, viewerUserId]);
  useEffect(() => game.setLinked(linked), [game, linked]);
  useEffect(() => {
    document.addEventListener("visibilitychange", game.look);
    return () => document.removeEventListener("visibilitychange", game.look);
  }, [game]);

  const { rules, phase, round, ends, seconds } = view;
  const { started, over, you, ready, forfeit } = live;
  const who: Names = useMemo(() => ({ names: live.names, you }), [live.names, you]);
  const preparing = phase === "prep" || phase === "ready";

  const seated = lobby.players;
  const hostName =
    seated.find(({ userId }) => userId === lobby.hostUserId)?.name ?? "l’hôte";
  const accepted = (userId: string) =>
    userId === lobby.hostUserId || live.accepted.includes(userId);
  const reading = seated.some(({ userId, isBot }) => !isBot && !accepted(userId));
  const asked = !started && role === "player" && !accepted(viewerUserId);
  const close = () => setCard(null);

  const infoOf = (side: Side, userId: string) => {
    if (!started) {
      if (userId === lobby.hostUserId) return "Choisit les règles";
      return accepted(userId) ? "Règles acceptées" : "Lit les règles";
    }
    if (!preparing) return pebbles(countOf(view, side));
    if (side === you) return ready[side] || phase === "ready" ? "Prêt" : "32 cailloux";
    return ready[side] ? "Prêt, c’est caché" : "Prépare encore";
  };

  const messageOf = (side: Side) => {
    if (phase === "prep") return prepMessage(view);
    if (phase === "ready") {
      return {
        name: live.names[side === 0 ? 1 : 0],
        title: "prépare encore",
        text: "Tes cailloux restent cachés",
      };
    }
    return turnMessage(view, side, who, "C’est son tour");
  };

  const texts =
    !over && phase !== "end"
      ? null
      : forfeit !== null
        ? {
            title: forfeit === you ? "Bien joué !" : `${live.names[forfeit]} gagne`,
            text: `${live.names[forfeit === 0 ? 1 : 0]} a quitté la partie.`,
          }
        : live.ends.length > 0
          ? endTexts(
              { ends: live.ends, match: over ? matchEnd(live.ends, rules) : null },
              who,
            )
          : null;
  const score = rules.manches > 1 && live.ends.length > 0 && (
    <Score ends={live.ends} names={live.names} />
  );
  const gestures = you !== null && (
    <Gestures table={game} view={view} onChangeAgain={() => game.changeAgain()} />
  );
  const other = you === 0 ? 1 : 0;

  return (
    <FrameInfo
      value={{
        badge: !started
          ? undefined
          : rules.manches > 1
            ? `Manche ${Math.min(ends.length + (phase === "end" ? 0 : 1), rules.manches) || 1}/${rules.manches}`
            : "Une manche",
        playing: started,
      }}
    >
      <OnlineFrame
        frame={IkibuguzoFrame}
        playerDetails={(player, seat) => {
          const side: Side = seat === 0 ? 0 : 1;
          const active =
            started &&
            !over &&
            (preparing ? side === you : phase !== "end" && round?.side === side);
          return {
            near: side === view.near,
            color: side === view.near ? "#f1ead9" : "#e9a18f",
            info: infoOf(side, player.userId),
            active,
            secondsLeft: seconds,
            secondsTotal: preparing ? rules.temps : 60,
            message: active ? messageOf(side) : undefined,
          };
        }}
        actions={[
          { label: "Comment jouer", icon: RulesIcon, onClick: () => setCard("how") },
        ]}
        settings={<DeviceSettings paid={paid} />}
        agreement={{
          settings: (editable) => (
            <RulesChoices
              rules={rules}
              editable={editable}
              onChange={(changes) => room.send("updateLobbySettings", changes)}
            />
          ),
          options: { ...rules },
          blocked: reading ? "On lit tes règles" : null,
          todo: asked
            ? { label: "Lire les règles", onClick: () => setTalking(null) }
            : null,
        }}
        end={
          texts && over
            ? {
                title: texts.title,
                text: (
                  <>
                    {texts.text}
                    {score}
                  </>
                ),
                image: <Knob />,
                wait: phase !== "end",
                waiting: gestures,
              }
            : null
        }
        bottom={gestures}
        card={
          card === "how" ? (
            <HowToPlay rules={rules} onClose={close} />
          ) : asked && live.rules && talking !== live.rules ? (
            <FrameCard
              key="agree"
              className={CARD_SIZE}
              title={`Les règles ${ofName(hostName)}`}
              onClose={() => setTalking(live.rules)}
              actions={
                <>
                  <CardButton main onClick={() => game.acceptRules(live.rules)}>
                    J’accepte, je joue
                  </CardButton>
                  <CardButton tone="mauve" onClick={() => setTalking(live.rules)}>
                    {silent ? "Regarder la table" : `En parler avec ${hostName}`}
                  </CardButton>
                  <CardButton tone="link" onClick={() => leave()}>
                    Voir les autres tables
                  </CardButton>
                </>
              }
            >
              {silent ? "Lis-les avant de jouer." : "Vous pouvez en parler avant de jouer."}
              <RulesTable rules={rules} />
            </FrameCard>
          ) : (
            texts &&
            !over && (
              <FrameCard
                key="round"
                title={texts.title}
                image={<Knob />}
                actions={
                  you !== null && (
                    <>
                      <CardButton main disabled={ready[you]} onClick={() => game.nextRound()}>
                        {ready[you] ? `On attend ${live.names[other]}…` : `Manche ${ends.length + 1}`}
                      </CardButton>
                      <p className="text-[13.5px] text-[#6b6380]">
                        {live.next === you
                          ? "Cette fois, tu commences."
                          : `Cette fois, ${live.names[live.next]} commence.`}
                      </p>
                    </>
                  )
                }
              >
                {texts.text}
                {score}
              </FrameCard>
            )
          )
        }
      >
        <IkibuguzoBoard
          table={game}
          view={view}
          names={who}
          hands={you === null ? [] : [you]}
          // For points, counting is part of the game.
          settings={paid ? { ...settings, landing: false } : settings}
        />
      </OnlineFrame>
    </FrameInfo>
  );
}

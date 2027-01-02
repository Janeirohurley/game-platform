"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Check, DoorClosed, Settings2, Wifi } from "lucide-react";

import {
  CardButton,
  FrameCard,
} from "@/components/game-frame/frame-card";
import {
  Announcement,
  BigButton,
  GameFrame,
  panelLeft,
  SmallButton,
  TurnMessage,
  type FrameAction,
  type FrameComponent,
  type FramePlayer,
} from "@/components/game-frame/game-frame";
import {
  Celebration,
  MoodChoices,
  type EndMood,
} from "@/components/game-frame/mood";
import { PhoneScreen } from "@/components/game-frame/phone-screen";
import { CARD_SIZE } from "@/components/game-frame/wooden-frame";
import { Coin } from "@/components/coins";
import { PaidBackCard, PaidEndCard, type EndPlayer } from "@/components/paid/end-cards";
import { PAID_CARD, PayCard } from "@/components/paid/pay-card";
import { Face } from "@/components/profile/profile-shared";
import { RoomChat } from "@/components/realtime/chat";
import { FrozenAlert } from "@/components/wallet/frozen-points";
import { ReportCard, type ReportTarget } from "@/components/reports/report-card";
import { copyText } from "@/lib/copy-text";
import { gameName, getGameBySlug, tableTitle, variantName } from "@/lib/games/registry";
import { FROZEN, gainsOf, isPaid, money, whole } from "@/lib/games/paid";
import { setupKey, writeText } from "@/lib/games/stored-text";
import { splitText } from "@/lib/games/stake";
import { seatsToTakeOver } from "@/lib/realtime/quick-play";
import type { Talk } from "@/lib/realtime/talk";
import {
  BOT_DIFFICULTY_LABELS,
  type LobbyPlayerView,
} from "@/lib/realtime/types";

import { CallBar } from "./call-bar";
import { Countdown } from "./countdown";
import { JoinRequests } from "./join-requests";
import { useMatch, type Match } from "./match-context";
import { AskFailed } from "./net-window";
import { PlayerCamera } from "./player-camera";
import { PlayersPanel, type PanelPlayer } from "./players-panel";
import { SettingsCard } from "./settings-card";
import { TalkSwitches } from "./talk-switches";
import { AskCard } from "./ask-card";

type GameDetails = Pick<
  FramePlayer,
  | "info"
  | "color"
  | "active"
  | "secondsLeft"
  | "board"
  | "onFollow"
  | "followed"
  | "side"
  | "near"
  | "message"
  | "jail"
  | "die"
  | "seat"
  | "score"
  | "secondsTotal"
  | "turn"
>;

/** What the players settle before the start, in the games that have rules to choose. */
export interface Agreement {
  /** Shown with the settings of the table. */
  settings: (editable: boolean) => ReactNode;
  /** The choices of « Prépare ta partie », kept when the match is played again. */
  options: Record<string, string | number>;
  /** Why the host cannot start yet. */
  blocked: string | null;
  /** What is asked of a player, instead of waiting for the host. */
  todo: { label: string; onClick: () => void } | null;
}

type Question = "quit" | "close" | "settings" | "device" | "ask";

const isSent = ({ status }: Match["request"]) =>
  status === "pending" || status === "submitting" || status === "retrying";

/**
 * The frame of a game played online: the waiting table, the match, its end.
 * The game declares what is its own, exactly like in `LocalFrame`.
 */
export function OnlineFrame({
  playerDetails,
  actions = [],
  announcement,
  bottom,
  card,
  end,
  frame: Frame,
  agreement,
  settings,
  children,
}: {
  /** What the game knows of a player, by seat order. */
  playerDetails: (player: LobbyPlayerView, seat: number) => GameDetails;
  actions?: FrameAction[];
  announcement?: ReactNode;
  /** The turn, once the match runs. */
  bottom?: ReactNode;
  /** A choice asked by the game itself (chess promotion). */
  card?: ReactNode;
  /** The result, once the match is over. */
  end: {
    title: string;
    text?: ReactNode;
    /** The piece of the winner, above the card. */
    image?: ReactNode;
    /** The last move is still being shown. */
    wait?: boolean;
    /** Under the board meanwhile: a way to see its end now. */
    waiting?: ReactNode;
    mood?: EndMood;
  } | null;
  /** The frame of the game, when it has its own: it shows the faces. */
  frame?: FrameComponent;
  agreement?: Agreement;
  /** What the game lets this device choose, above the sound and the effects. */
  settings?: ReactNode;
  children: ReactNode;
}) {
  const Shell = Frame ?? GameFrame;
  const match = useMatch();
  const { lobby, role, voice, viewerUserId, gameId, request } = match;
  const [question, setQuestion] = useState<Question | null>(null);
  const [panel, setPanel] = useState({ players: false, chat: false });
  const [unread, setUnread] = useState(0);
  const [endHidden, setEndHidden] = useState(false);
  const [result, setResult] = useState(end);
  /** The players by seat at the start: a departure must not shift the sides. */
  const [order, setOrder] = useState<string[] | null>(null);
  /** Everyone at the start of a paid match, with their place at its end. */
  const [roster, setRoster] = useState<(EndPlayer & { isBot?: boolean })[]>([]);
  /** The state of my request whose card was put away. */
  const [seenRequest, setSeenRequest] = useState<string | null>(null);
  /** The last request found no answer, and it was sent again. */
  const [askedAgain, setAskedAgain] = useState(false);
  const [priceSeen, setPriceSeen] = useState(false);
  /** Who can be reported in the open window; more than one: it asks who. */
  const [reporting, setReporting] = useState<ReportTarget[] | null>(null);

  const isHost = role === "admin";
  const { off } = lobby;
  const chatOff = off.includes("chat");
  const voiceOff = off.includes("voice");
  // Opened again, it does not jump on the board.
  if (chatOff && panel.chat) setPanel({ ...panel, chat: false });
  if (chatOff && unread > 0) setUnread(0);
  const setTalk = (name: Talk, open: boolean) => match.room.send("setTalk", { name, open });
  const paid = isPaid(lobby.stake) ? lobby.stake : null;
  const ranked = Boolean(
    lobby.players.find(({ userId }) => userId === viewerUserId)?.place,
  );
  const waiting = lobby.phase === "waiting" || lobby.phase === "ready";
  const finished = lobby.phase === "finished";
  const seated = [...lobby.players].sort((a, b) => a.seat - b.seat);
  const left = seatsToTakeOver({
    ...lobby,
    players: seated.length,
    unit: lobby.stake.unit,
  });
  if (!waiting && !order) {
    setOrder(seated.map(({ userId }) => userId));
    setRoster(
      seated.map(({ userId, name, avatarUrl, isBot }) => ({ userId, name, avatarUrl, isBot, place: 0 })),
    );
  }
  // Places come one by one, and leave with their player.
  const placed = roster.map((player) => {
    const place = seated.find(({ userId }) => userId === player.userId)?.place || player.place;
    return place === player.place ? player : { ...player, place };
  });
  if (placed.some((player, index) => player !== roster[index])) setRoster(placed);
  const host = seated.find(({ userId }) => userId === lobby.hostUserId);
  const hostName = host?.name ?? "L’hôte";

  // Those who left before the end too. A visitor has no account to report with.
  const others = viewerUserId
    ? [...new Map([...roster, ...seated].map((player) => [player.userId, player])).values()].filter(
        ({ userId, isBot }) => userId !== viewerUserId && !isBot,
      )
    : [];

  const players = seated.map((player, index): PanelPlayer => {
    const start = order?.indexOf(player.userId) ?? -1;
    const seat = start < 0 ? index : start;
    const me = player.userId === viewerUserId;
    const inVoice = voice.participants.find(
      ({ userId }) => userId === player.userId,
    );
    const micMuted = player.isBot || voiceOff
      ? undefined
      : me
        ? voice.status !== "connected" || voice.muted || voice.adminMuted
        : !inVoice?.audible;
    const details = playerDetails(player, seat);
    const face = Frame && <Face src={player.avatarUrl} className="size-full" />;

    return {
      ...details,
      face,
      id: player.userId,
      name: me ? "Toi" : player.name,
      info: player.isBot
        ? `Ordinateur ${(BOT_DIFFICULTY_LABELS[player.botDifficulty ?? ""] ?? "").toLowerCase()}`
        : paid && waiting
          ? (
            <span className="inline-flex items-center gap-0.5 font-semibold">
              <Check aria-hidden strokeWidth={3} className="size-3.5" />
              Payé
            </span>
          )
          : details.info,
      me,
      bot: player.isBot,
      active: lobby.phase === "playing" && details.active,
      away: !player.isBot && !player.connected && !finished,
      host: player === host,
      micMuted,
      speaking: !voiceOff && inVoice?.speaking,
      video:
        voice.mediaRoom && !player.isBot && !off.includes("video") ? (
          <PlayerCamera userId={player.userId} color={details.color} face={face} />
        ) : undefined,
      micText: player.isBot
        ? "Ordinateur"
        : !player.connected
          ? "Déconnecté"
          : voiceOff
          ? ""
          : player.adminMuted
            ? "Micro coupé par l’hôte"
            : micMuted
              ? "Micro coupé"
              : "Micro ouvert",
      onMute:
        isHost && !me && inVoice && !voiceOff
          ? () =>
              match.room.send("voice:admin-mute", {
                userId: player.userId,
                muted: inVoice.audible,
              })
          : undefined,
      onReport: others.some(({ userId }) => userId === player.userId)
        ? () => setReporting([player])
        : undefined,
    };
  });

  // Those who left keep their face next to their messages.
  const faces = Object.fromEntries(
    [...roster, ...seated].map(({ userId, avatarUrl }) => [userId, avatarUrl]),
  );

  const closing = useRef(false);
  const toggle = async (name: "players" | "chat") => {
    if (closing.current) return;
    if (panel[name]) {
      closing.current = true;
      await panelLeft(name === "chat" ? "Chat" : "Joueurs");
      closing.current = false;
    }
    setPanel((old) =>
      // No room for both next to a board on a small screen.
      window.innerWidth < 1024
        ? { players: false, chat: false, [name]: !old[name] }
        : { ...old, [name]: !old[name] },
    );
  };

  const news =
    match.connection.status === "synchronizing"
      ? "On te remet à la table…"
      : match.connection.status === "degraded"
        ? "Ta connexion est faible."
        : (match.notice ??
          (waiting && role === "player" && request.status === "accepted"
            ? "Ta demande est acceptée."
            : null));

  // Kept as it was at the end: the players leave the table one by one.
  if (finished && end && !result) setResult(end);

  const requestKey = isSent(request) ? "sent" : request.status;
  const over: typeof end = finished
    ? (result ?? end ?? { title: "Partie terminée" })
    : null;

  const reportLink = others.length > 0 && (
    <CardButton tone="link" onClick={() => setReporting(others)}>
      Signaler {others.length === 1 ? others[0].name : "un joueur"}
    </CardButton>
  );

  return (
    <Shell
      title={nameOf(gameId)}
      players={players}
      freeSeats={
        waiting ? Math.max(0, lobby.targetPlayers - seated.length) : left
      }
      seats={lobby.targetPlayers}
      actions={[
        ...actions,
        {
          label: "Réglages",
          icon: Settings2,
          onClick: () => setQuestion(waiting ? "settings" : "device"),
        },
        ...(isHost
          ? [
              {
                label: "Fermer la table",
                icon: DoorClosed,
                alert: true,
                // Closing a paid match under way would be leaving it.
                onClick: () =>
                  setQuestion(paid && lobby.phase === "playing" ? "quit" : "close"),
              },
            ]
          : []),
      ]}
      pot={paid && <Pot match={match} />}
      announcement={
        <>
          {isHost && (waiting || left > 0) && (
            <JoinRequests
              requests={lobby.pendingPlayerRequests}
              shown={Frame ? 1 : 2}
              full={seated.length >= lobby.targetPlayers}
              onAnswer={({ userId, requestId }, accepted) =>
                match.room.send(accepted ? "approveJoin" : "rejectJoin", {
                  userId,
                  requestId,
                })
              }
            />
          )}
          {news ? (
            <Announcement>{news}</Announcement>
          ) : (
            !waiting && announcement
          )}
        </>
      }
      left={
        panel.players && (
          <PlayersPanel
            players={players}
            spectators={lobby.spectators.map(
              ({ name }) => name || "Quelqu’un",
            )}
            startedAt={lobby.startedAt}
            voice={voiceOff ? null : voice}
            onClose={() => toggle("players")}
          />
        )
      }
      right={
        !chatOff && (
          <RoomChat
            room={match.room}
            viewerUserId={viewerUserId}
            faces={faces}
            open={panel.chat}
            onClose={() => toggle("chat")}
            onUnreadChange={setUnread}
          />
        )
      }
      bottom={
        waiting || (role === "pending" && !finished) ? (
          <WaitingBottom
            match={match}
            hostName={hostName}
            agreement={agreement}
            onAsk={() =>
              paid ? setQuestion("ask") : request.submit?.()
            }
            onLeave={() => match.leave()}
          />
        ) : over ? (
          end?.wait ? (
            end.waiting
          ) : (
            endHidden && (
              <BigButton onClick={() => setEndHidden(false)}>
                Et maintenant ?
              </BigButton>
            )
          )
        ) : role === "admin" || role === "player" ? (
          bottom
        ) : (
          <div className="flex flex-col items-center gap-1.5">
            {bottom}
            <p className="rounded-full bg-white px-3 py-0.5 text-sm font-bold text-[#14102b]">
              Tu regardes la partie
            </p>
            {request.submit && (
              <SmallButton
                disabled={isSent(request)}
                onClick={() => setQuestion("ask")}
              >
                Reprendre une place
              </SmallButton>
            )}
          </div>
        )
      }
      bar={
        <CallBar
          voice={voice}
          off={off}
          spectators={lobby.spectators.length}
          playersOpen={panel.players}
          onTogglePlayers={() => toggle("players")}
          chatOpen={panel.chat}
          onToggleChat={() => toggle("chat")}
          unread={unread}
        />
      }
      onQuit={() => (over ? match.leave() : setQuestion("quit"))}
    >
      {children}
      {match.countdown !== null && <Countdown seconds={match.countdown} />}
      {renderCard()}
      {/* Its own window: a card of the match never takes away what is written. */}
      {reporting && (
        <ReportCard players={reporting} roomId={match.room.roomId} onClose={() => setReporting(null)} />
      )}
      {/* The table is settled upright, then the phone turns for the match. */}
      <PhoneScreen landscape={!waiting && getGameBySlug(gameId)?.landscape} />
      {over?.mood && !end?.wait && <Celebration mood={over.mood} />}
    </Shell>
  );

  /** One card at a time, the most urgent first. */
  function renderCard(): ReactNode {
    const { pending, connection } = match;
    const stay = () => setQuestion(null);

    if (pending) {
      const leaving = pending.kind === "leaving";
      return (
        <FrameCard
          key="pending"
          title={leaving ? "Tu quittes la table…" : "On ferme la table…"}
          actions={
            pending.error && (
              <>
                <CardButton main onClick={pending.retry}>
                  Réessayer
                </CardButton>
                <CardButton onClick={pending.giveUp}>
                  {leaving ? "Quitter quand même" : "Garder la table"}
                </CardButton>
              </>
            )
          }
        >
          {pending.error ?? "Un instant."}
        </FrameCard>
      );
    }

    if (
      connection.status === "reconnecting" ||
      connection.status === "failed"
    ) {
      const failed = connection.status === "failed";
      const playing = paid && role !== "spectator" && lobby.phase === "playing" && !ranked;
      if (playing && question === "quit") return paidQuit(stay);
      if (playing) {
        return (
          <FrameCard
            key="connection"
            className={PAID_CARD}
            title={
              <>
                <span
                  aria-hidden
                  className="mx-auto mb-3 grid size-16 place-items-center rounded-full bg-[#ece7f7]"
                >
                  <Wifi strokeWidth={2.4} className="size-8" />
                </span>
                Connexion perdue
              </>
            }
            actions={
              <>
                <CardButton main disabled={!failed} onClick={connection.retry}>
                  {failed ? "Réessayer" : "On essaie…"}
                </CardButton>
                <CardButton tone="link" onClick={() => setQuestion("quit")}>
                  Quitter la partie
                </CardButton>
              </>
            }
          >
            <p>
              On essaie de te ramener dans la partie. Ta place et tes{" "}
              {money(paid.amount)} sont gardés.
            </p>
            <TimeLeft seconds={lobby.stake.returnSeconds} />
            <p className="mt-3 text-[13.5px]">
              Si la panne vient du site, tout le monde récupère ses points.
            </p>
          </FrameCard>
        );
      }
      return (
        <FrameCard
          key="connection"
          title="Connexion perdue"
          actions={
            <>
              <CardButton main disabled={!failed} onClick={connection.retry}>
                {failed ? "Réessayer" : "On essaie…"}
              </CardButton>
              <CardButton onClick={() => match.leave()}>
                Quitter la partie
              </CardButton>
            </>
          }
        >
          {failed
            ? "Vérifie ton réseau, puis réessaie."
            : "On te remet à la table. Ta place est gardée un moment."}
        </FrameCard>
      );
    }

    if (
      question === "quit" &&
      paid &&
      lobby.phase === "playing" &&
      !ranked &&
      (role === "admin" || role === "player")
    ) {
      return paidQuit(stay);
    }

    if (question === "quit") {
      return (
        <FrameCard
          key="quit"
          title="Quitter la partie ?"
          onClose={stay}
          actions={
            <>
              <CardButton main onClick={stay}>
                Rester
              </CardButton>
              <CardButton onClick={() => match.leave()}>
                Quitter la partie
              </CardButton>
            </>
          }
        >
          {role === "spectator"
            ? "Tu pourras revenir regarder."
            : role === "pending"
              ? "Ta demande sera annulée."
              : ranked
                ? "Ton résultat est gardé."
                : paid && waiting
                  ? `Tes ${money(paid.amount)} reviennent.`
                  : isHost && seated.some((p) => p !== host && !p.isBot)
                    ? "Tu perds ta place, et un autre joueur devient l’hôte."
                    : "Tu perds ta place à la table."}
        </FrameCard>
      );
    }

    if (question === "close") {
      return (
        <FrameCard
          key="close"
          title="Fermer la table ?"
          onClose={stay}
          actions={
            <>
              <CardButton main onClick={stay}>
                Garder la table
              </CardButton>
              <CardButton
                onClick={() => {
                  stay();
                  match.close();
                }}
              >
                Fermer pour tous
              </CardButton>
            </>
          }
        >
          {paid && waiting
            ? `Chacun récupère ses ${money(paid.amount)}.`
            : "La partie s’arrête pour tout le monde, sans retour possible."}
          {lobby.phase === "playing" &&
            !ranked &&
            " Elle compte comme une défaite pour toi."}
        </FrameCard>
      );
    }

    if (question === "settings" && waiting) {
      return (
        <SettingsCard
          key="settings"
          lobby={lobby}
          editable={isHost}
          onUpdate={(settings) =>
            match.room.send("updateLobbySettings", settings)
          }
          onTalk={setTalk}
          onClose={stay}
        >
          {agreement?.settings(isHost)}
        </SettingsCard>
      );
    }

    if (question === "device") {
      return (
        <FrameCard
          key="device"
          className={CARD_SIZE}
          title="Réglages"
          onClose={stay}
          actions={
            <CardButton main onClick={stay}>
              Revenir au jeu
            </CardButton>
          }
        >
          {settings}
          <MoodChoices />
          {isHost && !finished && (
            <div className="mt-3.5">
              <TalkSwitches lobby={lobby} editable onChange={setTalk} />
            </div>
          )}
        </FrameCard>
      );
    }

    // Came to play: the price is the first thing to answer.
    const mustAgree =
      paid &&
      !match.askedOnList &&
      request.wanted &&
      request.status === "idle" &&
      !priceSeen;
    if ((question === "ask" || mustAgree) && request.submit) {
      const close = () => {
        setPriceSeen(true);
        stay();
      };
      if (paid) {
        return (
          <PayCard
            key="ask"
            gameTitle={tableTitle(gameId, lobby.variant)}
            hostName={hostName}
            players={lobby.targetPlayers}
            stake={paid}
            rakeBps={lobby.stake.rakeBps}
            onPay={() => {
              close();
              setSeenRequest(null);
              request.submit?.();
            }}
            onClose={close}
            onFree={() => match.leave(`/games/${gameId}/play`)}
          />
        );
      }
      return (
        <AskCard
          key="ask"
          onAsk={() => {
            close();
            setSeenRequest(null);
            request.submit?.();
          }}
          onClose={close}
        />
      );
    }

    if (
      !finished &&
      (role === "pending" || role === "spectator") &&
      requestKey !== "idle" &&
      requestKey !== "accepted" &&
      requestKey !== "cancelled" &&
      requestKey !== seenRequest
    ) {
      const watch = () => setSeenRequest(requestKey);

      if (requestKey === "sent") {
        return (
          <FrameCard
            key="sent"
            title="Demande envoyée"
            onClose={watch}
            actions={
              <>
                <CardButton main onClick={watch}>
                  Regarder en attendant
                </CardButton>
                <CardButton
                  disabled={role !== "pending"}
                  onClick={request.cancel}
                >
                  Annuler ma demande
                </CardButton>
              </>
            }
          >
            {hostName} doit t’accepter à la table.
          </FrameCard>
        );
      }
      const cannotPay = Boolean(paid && request.reason && request.reason !== "declined");
      if (paid && request.reason === "no-points" && request.submit) {
        return (
          <PayCard
            key="ask"
            gameTitle={tableTitle(gameId, lobby.variant)}
            hostName={hostName}
            players={lobby.targetPlayers}
            stake={paid}
            rakeBps={lobby.stake.rakeBps}
            onPay={() => {
              setSeenRequest(null);
              request.submit?.();
            }}
            onClose={watch}
            onFree={() => match.leave(`/games/${gameId}/play`)}
          />
        );
      }
      // Nobody refused: the request found no answer.
      if (requestKey === "failed" && !request.reason && request.submit) {
        return (
          <AskFailed
            key={`silent-${askedAgain}`}
            gameId={gameId}
            again={askedAgain}
            paid={Boolean(paid)}
            onRetry={() => {
              setAskedAgain(true);
              setSeenRequest(null);
              request.submit?.();
            }}
            onClose={watch}
          />
        );
      }
      if (request.error === FROZEN) return <FrozenAlert key="frozen" onClose={watch} closeLabel="Regarder" />;
      return (
        <FrameCard
          key="refused"
          title={
            cannotPay
              ? "Tu n’as pas la place"
              : requestKey === "rejected"
                ? "Demande refusée"
                : "Pas de place"
          }
          onClose={watch}
          actions={
            <>
              <CardButton main onClick={() => match.leave()}>
                Voir les autres tables
              </CardButton>
              {request.submit && (
                <CardButton
                  onClick={() => {
                    setSeenRequest(null);
                    if (paid) setQuestion("ask");
                    else request.submit?.();
                  }}
                >
                  Demander encore
                </CardButton>
              )}
              <CardButton onClick={watch}>Regarder</CardButton>
            </>
          }
        >
          {waiting || request.error
            ? request.error
            : "La partie a commencé sans toi."}
        </FrameCard>
      );
    }

    if (over && !endHidden && !end?.wait && paid) {
      const played = roster.some(({ userId }) => userId === viewerUserId);
      const { refunded, payouts } = lobby.stake;
      const hide = () => setEndHidden(true);
      if (refunded && played) {
        return (
          <PaidBackCard
            key="end"
            stake={paid}
            reason={refunded}
            report={reportLink}
            received={payouts[viewerUserId] ?? paid.amount}
            onTables={() => match.leave()}
            onStay={hide}
          />
        );
      }
      return (
        <PaidEndCard
          key="end"
          stake={paid}
          title={over.title}
          image={over.image}
          text={over.text}
          payouts={payouts}
          players={roster}
          viewerUserId={viewerUserId}
          report={reportLink}
          onReplay={() => {
            // A new table, prepared like this one: everyone confirms again.
            const { targetPlayers: players } = lobby;
            const { amount, split, unit } = paid;
            writeText(
              setupKey(gameId),
              JSON.stringify({
                way: "online",
                ways: { online: { options: { players, variant: lobby.variant ?? "", ...agreement?.options }, stake: { amount, split, unit } } },
              }),
            );
            match.leave(`/games/${gameId}/prepare?mode=online`);
          }}
          onTables={() => match.leave()}
          onStay={hide}
        />
      );
    }

    if (over && !endHidden && !end?.wait) {
      return (
        <FrameCard
          key="end"
          title={over.title}
          image={over.image}
          onClose={() => setEndHidden(true)}
          actions={
            <>
              <CardButton
                main
                onClick={() =>
                  match.leave(`/games/${gameId}/prepare?mode=online`)
                }
              >
                Ouvrir une autre table
              </CardButton>
              <CardButton tone={Frame && "mauve"} onClick={() => match.leave()}>
                {Frame ? "Voir les tables" : "Voir les tables ouvertes"}
              </CardButton>
              <CardButton tone={Frame && "link"} onClick={() => match.leave("/games")}>
                Choisir un autre jeu
              </CardButton>
              <CardButton tone={Frame && "link"} onClick={() => setEndHidden(true)}>
                Rester pour parler
              </CardButton>
              {reportLink}
            </>
          }
        >
          {over.text}
        </FrameCard>
      );
    }

    return card;
  }

  /** What leaving a paid match costs is written on the button. */
  function paidQuit(stay: () => void) {
    const { amount, split } = paid!;
    const [first] = gainsOf(paid!, roster.length || seated.length, lobby.stake.rakeBps);
    return (
      <FrameCard
        key="quit"
        className={PAID_CARD}
        title="Quitter la partie ?"
        onClose={stay}
        actions={
          <>
            <CardButton main onClick={stay}>
              Rester
            </CardButton>
            <CardButton tone="red" onClick={() => match.leave()}>
              Quitter et perdre {money(amount)}
            </CardButton>
          </>
        }
      >
        La partie a commencé. Si tu pars, tu perds tes {money(amount)} et tu ne peux
        plus {split.length > 1 ? "rien gagner" : `gagner les ${whole(first)}`}.
      </FrameCard>
    );
  }
}

/** The pot of a paid table, always in sight. */
function Pot({ match: { lobby } }: { match: Match }) {
  const { stake, phase, targetPlayers, players } = lobby;
  if (!isPaid(stake)) return null;
  const waiting = phase === "waiting" || phase === "ready";
  const full = stake.amount * targetPlayers;
  const missing = waiting && players.length < targetPlayers;
  // « à gagner » is what the players share, without the part of the site.
  const shown =
    missing || stake.refunded
      ? stake.pot
      : gainsOf(stake, stake.pot / stake.amount, stake.rakeBps).reduce((sum, gain) => sum + gain, 0);
  return (
    <p className="flex min-h-10 max-w-full flex-wrap items-center justify-center gap-x-2 rounded-full border-[1.5px] border-[#ffd54a66] bg-[#14102b]/85 px-4 py-0.5 text-[14.5px] font-semibold md:text-base">
      <Coin className="w-6" />
      <strong className="font-(family-name:--font-lilita) text-2xl leading-none font-normal text-[#ffd54a]">
        {whole(shown)}
      </strong>
      {shown > 1 ? "points" : "point"}
      {stake.refunded
        ? " rendus"
        : missing
          ? `, ${whole(full)} à ${targetPlayers} joueurs`
          : Object.keys(stake.payouts).length > 0
            ? " gagnés"
            : " à gagner"}
    </p>
  );
}

/** Counts down from the moment the connection was lost. */
function TimeLeft({ seconds }: { seconds: number }) {
  const [end] = useState(() => Date.now() + seconds * 1_000);
  const [left, setLeft] = useState(seconds);
  useEffect(() => {
    const timer = setInterval(
      () => setLeft(Math.max(0, Math.ceil((end - Date.now()) / 1_000))),
      500,
    );
    return () => clearInterval(timer);
  }, [end]);

  return (
    <p role="timer" className="mt-3.5 rounded-[18px] bg-[#f1edfb] p-2.5 text-sm font-semibold">
      <strong className="block font-(family-name:--font-lilita) text-[44px] leading-tight font-normal text-[#14102b]">
        {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}
      </strong>
      {left > 0 ? "pour revenir" : "Le temps est passé, on regarde s’il reste ta place."}
    </p>
  );
}

function nameOf(gameId: string): string {
  const game = getGameBySlug(gameId);
  return game ? gameName(game) : gameId;
}

/** Before the match: what each one can do at the table. */
function WaitingBottom({
  match,
  hostName,
  agreement,
  onAsk,
  onLeave,
}: {
  match: Match;
  hostName: string;
  agreement?: Agreement;
  onAsk: () => void;
  onLeave: () => void;
}) {
  const { stake, players } = match.lobby;
  const { role } = match;
  const rules = variantName(match.gameId, match.lobby.variant);

  if (isPaid(stake) && (role === "admin" || role === "player")) {
    const missing = Math.max(0, seatsToStart(match) - players.length);
    return (
      <section className="pointer-events-auto w-full max-w-[420px] rounded-[24px] bg-[#14102b]/90 px-[18px] pt-3 pb-4">
        <h2 className="font-(family-name:--font-lilita) text-2xl leading-tight lg:text-[28px]">
          {missing > 0
            ? `Il manque ${missing} joueur${missing > 1 ? "s" : ""}`
            : role === "admin"
              ? (agreement?.blocked ?? "Tout le monde a payé")
              : agreement?.todo
                ? "Tout le monde a payé"
                : `${hostName} va démarrer`}
        </h2>
        {rules && <p className="text-[14.5px] font-bold text-[#ffd54a]">{rules}</p>}
        <p className="mt-1 mb-3 text-[14.5px] text-[#d6cff0]">
          Tu peux encore partir : tes {money(stake.amount)} reviennent.
        </p>
        {(role === "admin" || agreement?.todo) && (
          <div className="mb-3 flex justify-center">
            <WaitingActions match={match} hostName={hostName} agreement={agreement} onAsk={onAsk} />
          </div>
        )}
        <button
          type="button"
          onClick={onLeave}
          className="min-h-[46px] w-full cursor-pointer rounded-[15px] border-[1.5px] border-white/35 bg-white/10 px-4 text-[15.5px] font-bold outline-white hover:bg-white/20 focus-visible:outline-3 focus-visible:outline-offset-2"
        >
          Partir et reprendre mes points
        </button>
      </section>
    );
  }

  return (
    <div className="flex w-full flex-col items-center gap-2">
      {rules && (
        <p className="rounded-full bg-[#ffd54a] px-3 py-0.5 text-center text-sm font-bold text-[#14102b]">
          {rules}
        </p>
      )}
      {isPaid(stake) && (
        <p className="rounded-full bg-white px-3 py-0.5 text-center text-sm font-bold text-[#14102b]">
          Entrée : {money(stake.amount)}. {splitText(stake.split)}
        </p>
      )}
      <WaitingActions match={match} hostName={hostName} agreement={agreement} onAsk={onAsk} />
    </div>
  );
}

function WaitingActions({
  match,
  hostName,
  agreement,
  onAsk,
}: {
  match: Match;
  hostName: string;
  agreement?: Agreement;
  onAsk: () => void;
}) {
  const { lobby, role, request, room, gameId, countdown } = match;
  const [copied, setCopied] = useState(false);
  const missing = Math.max(0, seatsToStart(match) - lobby.players.length);
  const missingText = `Il manque ${missing} joueur${missing > 1 ? "s" : ""}`;
  const blocked = missing > 0 ? missingText : agreement?.blocked;

  if (role === "admin") {
    return (
      <div className="flex w-full max-w-[460px] items-center justify-center gap-2">
        <SmallButton
          onClick={async () => {
            const link = `${window.location.origin}/games/${gameId}/join/${room.roomId}`;
            setCopied(await copyText(link));
            window.setTimeout(() => setCopied(false), 2_500);
          }}
        >
          <span aria-live="polite">
            {copied ? "Lien copié" : "Copier le lien"}
          </span>
        </SmallButton>
        <BigButton
          // The server ignores a start without enough players.
          disabled={Boolean(blocked) || countdown !== null}
          onClick={() => room.send("startGame", {})}
        >
          <span className={blocked && !isPaid(lobby.stake) ? "text-[19px]" : undefined}>
            {blocked && !isPaid(lobby.stake) ? blocked : "Démarrer"}
          </span>
        </BigButton>
      </div>
    );
  }

  if (role === "player" && agreement?.todo) {
    return <BigButton onClick={agreement.todo.onClick}>{agreement.todo.label}</BigButton>;
  }

  if (role === "player") {
    return (
      <TurnMessage>
        {missing > 0 ? missingText : `${hostName} va démarrer la partie`}
      </TurnMessage>
    );
  }

  if (role === "pending") {
    return (
      <div className="flex flex-wrap items-center justify-center gap-2">
        <TurnMessage>{hostName} va te répondre</TurnMessage>
        <SmallButton onClick={request.cancel}>Annuler ma demande</SmallButton>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-center gap-2">
      <TurnMessage>Tu regardes la partie</TurnMessage>
      {request.submit && (
        <SmallButton disabled={isSent(request)} onClick={onAsk}>
          {isPaid(lobby.stake)
            ? `Jouer pour ${whole(lobby.stake.amount)}`
            : "Demander à jouer"}
        </SmallButton>
      )}
    </div>
  );
}

/** Tetris starts from its minimum; the others wait for a full table. */
const seatsToStart = ({ gameId, lobby }: Match) =>
  gameId === "tetris" ? lobby.minPlayers : lobby.targetPlayers;

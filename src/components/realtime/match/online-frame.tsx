"use client";

import { useState, type ReactNode } from "react";
import { DoorClosed, Settings2 } from "lucide-react";

import {
  CardButton,
  FrameCard,
} from "@/components/game-frame/frame-card";
import {
  Announcement,
  BigButton,
  GameFrame,
  SmallButton,
  TurnMessage,
  type FrameAction,
  type FramePlayer,
} from "@/components/game-frame/game-frame";
import { RoomChat } from "@/components/realtime/chat";
import { copyText } from "@/lib/copy-text";
import { gameName, getGameBySlug } from "@/lib/games/registry";
import { splitText, tokens } from "@/lib/games/stake";
import { seatsToTakeOver } from "@/lib/realtime/quick-play";
import {
  BOT_DIFFICULTY_LABELS,
  type LobbyPlayerView,
} from "@/lib/realtime/types";

import { CallBar } from "./call-bar";
import { Countdown } from "./countdown";
import { JoinRequests } from "./join-requests";
import { useMatch, type Match } from "./match-context";
import { PlayerCamera } from "./player-camera";
import { PlayersPanel, type PanelPlayer } from "./players-panel";
import { SettingsCard } from "./settings-card";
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
>;

type Question = "quit" | "close" | "settings" | "ask";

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
  end: { title: string; text?: ReactNode } | null;
  children: ReactNode;
}) {
  const match = useMatch();
  const { lobby, role, voice, viewerUserId, gameId, request } = match;
  const [question, setQuestion] = useState<Question | null>(null);
  const [panel, setPanel] = useState({ players: false, chat: false });
  const [unread, setUnread] = useState(0);
  const [endHidden, setEndHidden] = useState(false);
  const [result, setResult] = useState(end);
  /** The players by seat at the start: a departure must not shift the sides. */
  const [order, setOrder] = useState<string[] | null>(null);
  /** The state of my request whose card was put away. */
  const [seenRequest, setSeenRequest] = useState<string | null>(null);
  const [stakeSeen, setStakeSeen] = useState(false);

  const isHost = role === "admin";
  const staked = lobby.stake.amount > 0;
  const ranked = Boolean(
    lobby.players.find(({ userId }) => userId === viewerUserId)?.place,
  );
  const waiting = lobby.phase === "waiting" || lobby.phase === "ready";
  const finished = lobby.phase === "finished";
  const seated = [...lobby.players].sort((a, b) => a.seat - b.seat);
  const left = seatsToTakeOver({ ...lobby, players: seated.length });
  if (!waiting && !order) setOrder(seated.map(({ userId }) => userId));
  const host = seated.find(({ userId }) => userId === lobby.hostUserId);
  const hostName = host?.name ?? "L’hôte";

  const players = seated.map((player, index): PanelPlayer => {
    const start = order?.indexOf(player.userId) ?? -1;
    const seat = start < 0 ? index : start;
    const me = player.userId === viewerUserId;
    const inVoice = voice.participants.find(
      ({ userId }) => userId === player.userId,
    );
    const micMuted = player.isBot
      ? undefined
      : me
        ? voice.status !== "connected" || voice.muted || voice.adminMuted
        : !inVoice?.audible;
    const details = playerDetails(player, seat);

    return {
      ...details,
      id: player.userId,
      name: me ? "Toi" : player.name,
      info: player.isBot
        ? `Ordinateur ${(BOT_DIFFICULTY_LABELS[player.botDifficulty ?? ""] ?? "").toLowerCase()}`
        : details.info,
      active: lobby.phase === "playing" && details.active,
      away: !player.isBot && !player.connected && !finished,
      host: player === host,
      micMuted,
      speaking: inVoice?.speaking,
      video:
        voice.mediaRoom && !player.isBot ? (
          <PlayerCamera userId={player.userId} color={details.color} />
        ) : undefined,
      micText: player.isBot
        ? "Ordinateur"
        : !player.connected
          ? "Déconnecté"
          : player.adminMuted
            ? "Micro coupé par l’hôte"
            : micMuted
              ? "Micro coupé"
              : "Micro ouvert",
      onMute:
        isHost && !me && inVoice
          ? () =>
              match.room.send("voice:admin-mute", {
                userId: player.userId,
                muted: inVoice.audible,
              })
          : undefined,
    };
  });

  const toggle = (name: "players" | "chat") =>
    setPanel((old) =>
      // No room for both next to a board on a small screen.
      window.innerWidth < 1024
        ? { players: false, chat: false, [name]: !old[name] }
        : { ...old, [name]: !old[name] },
    );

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
  const over = finished
    ? (result ?? end ?? { title: "Partie terminée" })
    : null;

  return (
    <GameFrame
      title={nameOf(gameId)}
      players={players}
      freeSeats={
        waiting ? Math.max(0, lobby.targetPlayers - seated.length) : left
      }
      actions={[
        ...actions,
        ...(waiting
          ? [
              {
                label: "Réglages",
                icon: Settings2,
                onClick: () => setQuestion("settings"),
              },
            ]
          : []),
        ...(isHost
          ? [
              {
                label: "Fermer la table",
                icon: DoorClosed,
                alert: true,
                onClick: () => setQuestion("close"),
              },
            ]
          : []),
      ]}
      announcement={
        <>
          {isHost && (waiting || left > 0) && (
            <JoinRequests
              requests={lobby.pendingPlayerRequests}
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
            voice={voice}
            onClose={() => toggle("players")}
          />
        )
      }
      right={
        <RoomChat
          room={match.room}
          viewerUserId={viewerUserId}
          open={panel.chat}
          onClose={() => toggle("chat")}
          onUnreadChange={setUnread}
        />
      }
      bottom={
        waiting || (role === "pending" && !finished) ? (
          <WaitingBottom
            match={match}
            hostName={hostName}
            onAsk={() =>
              staked ? setQuestion("ask") : request.submit?.()
            }
          />
        ) : over ? (
          endHidden && (
            <BigButton onClick={() => setEndHidden(false)}>
              Et maintenant ?
            </BigButton>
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
    </GameFrame>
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
                : staked && !waiting
                  ? `Tu perds la partie et ta mise de ${tokens(lobby.stake.amount)}.`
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
          La partie s’arrête pour tout le monde, sans retour possible.
          {lobby.phase === "playing" &&
            !ranked &&
            (staked
              ? " Elle compte comme une défaite pour toi, et ta mise va aux autres."
              : " Elle compte comme une défaite pour toi.")}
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
          onClose={stay}
        />
      );
    }

    // Came to play: the stake is the first thing to answer.
    const mustAgree =
      staked && request.wanted && request.status === "idle" && !stakeSeen;
    if ((question === "ask" || mustAgree) && request.submit) {
      const close = () => {
        setStakeSeen(true);
        stay();
      };
      return (
        <AskCard
          key="ask"
          running={!waiting}
          stake={lobby.stake}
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
      return (
        <FrameCard
          key="refused"
          title={
            requestKey === "rejected" ? "Demande refusée" : "Pas de place"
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
                    if (staked) setQuestion("ask");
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

    if (over && !endHidden) {
      return (
        <FrameCard
          key="end"
          title={over.title}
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
              <CardButton onClick={() => match.leave()}>
                Voir les tables ouvertes
              </CardButton>
              <CardButton onClick={() => match.leave("/games")}>
                Choisir un autre jeu
              </CardButton>
              <CardButton onClick={() => setEndHidden(true)}>
                Rester pour parler
              </CardButton>
            </>
          }
        >
          {over.text}
          {staked && (
            <StakeResult
              match={match}
              played={order?.includes(viewerUserId) ?? false}
            />
          )}
        </FrameCard>
      );
    }

    return card;
  }
}

function nameOf(gameId: string): string {
  const game = getGameBySlug(gameId);
  return game ? gameName(game) : gameId;
}

/** Who got what, once the server has shared the stakes. */
function StakeResult({ match, played }: { match: Match; played: boolean }) {
  const { lobby, viewerUserId } = match;
  const { amount, payouts } = lobby.stake;
  const mine = payouts[viewerUserId] ?? 0;
  if (Object.keys(payouts).length === 0) return null;
  const others = lobby.players.filter(
    ({ userId }) => userId !== viewerUserId && payouts[userId],
  );

  return (
    <div className="mt-3 rounded-2xl bg-[#efeaf8] p-3 text-[#14102b]">
      {(played || mine > 0) && (
        <p className="font-bold">
          {mine === amount
            ? "Ta mise t’est rendue."
            : mine > 0
              ? `Tu reçois ${tokens(mine)}, mise comprise.`
              : `Tu perds ta mise de ${tokens(amount)}.`}
        </p>
      )}
      {others.map(({ userId, name }) => (
        <p key={userId}>
          {name} reçoit {tokens(payouts[userId])}.
        </p>
      ))}
    </div>
  );
}

/** Before the match: what each one can do at the table. */
function WaitingBottom({
  match,
  hostName,
  onAsk,
}: {
  match: Match;
  hostName: string;
  onAsk: () => void;
}) {
  const { stake } = match.lobby;
  return (
    <div className="flex w-full flex-col items-center gap-2">
      {stake.amount > 0 && (
        <p className="rounded-full bg-white px-3 py-0.5 text-center text-sm font-bold text-[#14102b]">
          Mise : {tokens(stake.amount)}. {splitText(stake.split)}
        </p>
      )}
      <WaitingActions match={match} hostName={hostName} onAsk={onAsk} />
    </div>
  );
}

function WaitingActions({
  match,
  hostName,
  onAsk,
}: {
  match: Match;
  hostName: string;
  onAsk: () => void;
}) {
  const { lobby, role, request, room, gameId, countdown } = match;
  const [copied, setCopied] = useState(false);
  const missing = Math.max(0, seatsToStart(match) - lobby.players.length);
  const missingText = `Il manque ${missing} joueur${missing > 1 ? "s" : ""}`;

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
          disabled={missing > 0 || countdown !== null}
          onClick={() => room.send("startGame", {})}
        >
          <span className={missing > 0 ? "text-[19px]" : undefined}>
            {missing > 0 ? missingText : "Démarrer"}
          </span>
        </BigButton>
      </div>
    );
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
          Demander à jouer
        </SmallButton>
      )}
    </div>
  );
}

/** Tetris starts from its minimum; the others wait for a full table. */
const seatsToStart = ({ gameId, lobby }: Match) =>
  gameId === "tetris" ? lobby.minPlayers : lobby.targetPlayers;

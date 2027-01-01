"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useRouter } from "next/navigation";
import type { Room } from "@colyseus/sdk";
import { RoomContext, RoomAudioRenderer } from "@livekit/components-react";

import { GameLoading } from "@/components/game-frame/game-loading";
import { useAnnouncement } from "@/components/game-frame/use-announcement";
import { readLobbySnapshot } from "@/lib/realtime/snapshot";
import {
  isTableGone,
  joinRoom,
  reconnectRoom,
  watchRoom,
} from "@/lib/realtime/client";
import { clearRoomSession, persistRoomSession } from "@/lib/realtime/session-url";
import type { LobbySnapshot, RoomChatMessage } from "@/lib/realtime/types";
import { readTalk, TALK, TALK_NAMES } from "@/lib/realtime/talk";
import { useLiveKitVoice } from "@/lib/realtime/use-livekit-voice";
import { seatsToTakeOver } from "@/lib/realtime/quick-play";
import { isPaid, money, refusalText } from "@/lib/games/paid";
import { termsOf } from "@/lib/games/stake";
import type { MatchRole } from "@/lib/realtime/use-match-room";
import { playSound, sounds } from "@/lib/sounds";
import { newId } from "@/lib/new-id";

import {
  MatchContext,
  type ConnectionStatus,
  type RequestStatus,
} from "./match-context";
import { TableClosed } from "./table-closed";

/**
 * A new connection starts empty. Shown at once, it would wipe the table off
 * the screen, and the 3D view of the game does not come back from that.
 */
const firstState = (room: Room) =>
  new Promise<void>((resolve, reject) => {
    if (readLobbySnapshot(room)) return resolve();
    const timer = setTimeout(() => reject(new Error("no state")), 5_000);
    const check = () => {
      if (!readLobbySnapshot(room)) return;
      clearTimeout(timer);
      room.onStateChange.remove(check);
      resolve();
    };
    room.onStateChange(check);
  });

/** Why a request got no seat. */
function rejectionText(reason: string | undefined, paid: boolean): string {
  const texts: Record<string, string> = {
    declined: "L’hôte n’a pas accepté cette fois.",
    "room-full": "La table est pleine. Réessaie si une place se libère.",
    "guests-watch-only": "Sans compte, tu peux regarder mais pas jouer.",
    "stake-changed": "Le prix a changé. Regarde le nouveau, puis redemande.",
    "left-match": "Tu as quitté cette partie. Tu peux seulement la regarder.",
  };
  return (
    texts[reason ?? ""] ??
    (paid ? refusalText(reason) : undefined) ??
    "Cette table n’accepte plus de joueurs."
  );
}

export interface MatchScreenProps {
  room: Room;
  gameId: string;
  viewerUserId: string;
  joinMode: "play" | "watch";
  /** The price already said yes to, on the list of the tables. */
  agreed?: string;
  /** Parent replaces the room so game views resubscribe to restored state. */
  onRoomReconnected: (room: Room) => void;
  /** Back to the open tables, once the server has confirmed the leave. */
  onLeft: () => void;
  /** The view of the game: it draws an `OnlineFrame`. */
  children: ReactNode;
}

/**
 * Everything a table needs, whatever the game: the seat request and its
 * retries, reconnection, voice, leaving and closing. Roles and permissions
 * derive from the server state; the server re-validates every action anyway.
 * It draws nothing itself: see `OnlineFrame`.
 */
export function MatchScreen({
  room,
  gameId,
  viewerUserId,
  joinMode,
  agreed: agreedBefore,
  onRoomReconnected,
  onLeft,
  children,
}: MatchScreenProps) {
  const router = useRouter();
  const [lobby, setLobby] = useState<LobbySnapshot | null>(() =>
    readLobbySnapshot(room),
  );
  const [notice, say] = useAnnouncement();
  /** Set while the server counts down before the start. */
  const [countdownSeconds, setCountdownSeconds] = useState<number | null>(null);
  const joinRequestId = useRef<string | null>(null);
  const [joinRequestStatus, setJoinRequestStatus] = useState<RequestStatus>("idle");
  const [joinRequestError, setJoinRequestError] = useState<string | null>(null);
  const [joinRequestReason, setJoinRequestReason] = useState<string | null>(null);
  /** The price the viewer said yes to. */
  const agreed = useRef<string | undefined>(undefined);
  const joinRetryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const joinRetryAttempt = useRef(0);
  const [, setJoinRetryTick] = useState(0);
  const retryRequestAfterReconnect = useRef(false);
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>(room.connection?.isOpen ? "synchronizing" : "reconnecting");
  const previousConnectionStatus = useRef(connectionStatus);
  const reconnectAttempts = useRef(0);
  const reconnectTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reconnectInFlight = useRef(false);
  const intentionalLeave = useRef(false);
  /**
   * A terminal action awaiting the server's confirmation (leave / close).
   * While set, a card blocks the stage: the client never
   * pretends the action happened before the server acknowledges it.
   */
  const [pendingAction, setPendingAction] = useState<
    { kind: "leaving" | "closing"; error: string | null } | null
  >(null);
  /** The server says it, then drops everyone: nothing to reconnect to. */
  const [roomClosed, setRoomClosed] = useState(false);
  /** The server forgot the table: same end, without anyone closing it. */
  const [gone, setGone] = useState(false);
  /** An administrator excluded the viewer: no way back to the table. */
  const [removed, setRemoved] = useState(false);
  /** Had a seat, hence an entry at a paid table. */
  const [hadSeat, setHadSeat] = useState(false);
  if (!hadSeat && lobby?.players.some(({ userId }) => userId === viewerUserId)) {
    setHadSeat(true);
  }
  useEffect(
    () =>
      room.onMessage("roomClosed", () => {
        intentionalLeave.current = true;
        setRoomClosed(true);
      }),
    [room],
  );
  useEffect(
    () =>
      room.onMessage("accountClosed", () => {
        intentionalLeave.current = true;
        clearRoomSession(room.roomId);
        setRemoved(true);
      }),
    [room],
  );
  const actionTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (actionTimer.current) clearTimeout(actionTimer.current);
    };
  }, []);

  // A confirmed close flips the phase to "closed" and takes over the
  // screen; drop the pending overlay (and its timer) so a late timeout
  // cannot flash an error over the closed-room notice.
  const closed = lobby?.phase === "closed" || roomClosed || gone || removed;
  useEffect(() => {
    if (closed) {
      if (actionTimer.current) clearTimeout(actionTimer.current);
      setPendingAction(null);
    }
  }, [closed]);

  // A refresh can happen after the request was sent but before the server
  // acknowledgement arrived. Restore the same id so reconciliation can find
  // an already-registered request, or retry it idempotently if it was not.
  useEffect(() => {
    const requestId = window.sessionStorage.getItem(
      `game-arena:join-request:${room.roomId}:${viewerUserId}`,
    );
    if (!requestId) return;
    joinRequestId.current = requestId;
    setJoinRequestStatus("retrying");
    setJoinRequestError("On vérifie ta demande…");
  }, [room.roomId, viewerUserId]);

  const recoverConnection = useCallback(
    async function reconnect(manual = false): Promise<void> {
      if (reconnectInFlight.current) return;
      if (manual) {
        reconnectAttempts.current = 0;
        if (reconnectTimer.current) clearTimeout(reconnectTimer.current);
      }
      reconnectInFlight.current = true;
      setConnectionStatus("reconnecting");
      try {
        let restored: Room;
        let mode = joinMode;
        try {
          restored = await reconnectRoom(room.reconnectionToken);
        } catch {
          // A timed-out seat token can still recover by authenticated room
          // identity; watchRoom also keeps anonymous spectators watch-only.
          restored =
            joinMode === "watch"
              ? await watchRoom(room.roomId)
              : await joinRoom(gameId, room.roomId, joinMode).catch((error) => {
                  // Back too late (started, full or left): it can be watched.
                  const { code = 0 } = error as { code?: number };
                  if (![4010, 4011, 4013].includes(code)) throw error;
                  mode = "watch";
                  return watchRoom(room.roomId);
                });
        }
        await firstState(restored);
        reconnectAttempts.current = 0;
        setConnectionStatus("synchronizing");
        if (mode !== joinMode) say("Tu es revenu trop tard. Tu peux regarder la fin.");
        persistRoomSession(restored, mode);
        onRoomReconnected(restored);
      } catch (error) {
        if (isTableGone(error)) {
          setGone(true);
          return;
        }
        const attempt = ++reconnectAttempts.current;
        if (attempt >= 8) {
          setConnectionStatus("failed");
          return;
        }
        const delay = Math.min(1_000 * 2 ** attempt, 10_000) + Math.random() * 300;
        reconnectTimer.current = setTimeout(() => {
          reconnectTimer.current = null;
          void reconnect(false);
        }, delay);
      } finally {
        reconnectInFlight.current = false;
      }
    },
    [gameId, joinMode, onRoomReconnected, room, say],
  );

  // The network is back: do not wait for the next try, the seat has a delay.
  useEffect(() => {
    const retry = () => {
      if (reconnectTimer.current || connectionStatus === "failed") {
        void recoverConnection(true);
      }
    };
    window.addEventListener("online", retry);
    return () => window.removeEventListener("online", retry);
  }, [connectionStatus, recoverConnection]);

  useEffect(() => {
    intentionalLeave.current = false;
    reconnectAttempts.current = 0;
    persistRoomSession(room, joinMode);
    return () => {
      if (reconnectTimer.current) clearTimeout(reconnectTimer.current);
      reconnectTimer.current = null;
      reconnectInFlight.current = false;
    };
  }, [joinMode, room]);

  useEffect(() => {
    const key = `game-arena:join-request:${room.roomId}:${viewerUserId}`;
    joinRequestId.current = window.sessionStorage.getItem(key);
    return () => {
      joinRequestId.current = null;
    };
  }, [room.roomId, viewerUserId]);

  useEffect(() => {
    const onDrop = () => setConnectionStatus("reconnecting");
    const onReconnect = () => setConnectionStatus("synchronizing");
    const onError = () => setConnectionStatus("degraded");
    const onLeave = () => {
      if (intentionalLeave.current) return;
      setConnectionStatus("reconnecting");
      void recoverConnection();
    };
    // The SDK retries the same socket by itself, 15 times by default: too
    // long before `recoverConnection`, which knows when the table is gone.
    room.reconnection.maxRetries = 5;
    room.onDrop(onDrop);
    room.onReconnect(onReconnect);
    room.onError(onError);
    room.onLeave(onLeave);
    return () => {
      room.onDrop.remove(onDrop);
      room.onReconnect.remove(onReconnect);
      room.onError.remove(onError);
      room.onLeave.remove(onLeave);
    };
  }, [recoverConnection, room]);

  useEffect(() => {
    return room.onMessage(
      "joinRequestRegistrationFailed",
      (payload: { reason?: string }) => {
        retryRequestAfterReconnect.current = true;
        setJoinRequestStatus("retrying");
        setJoinRequestError(
          payload?.reason === "persistence-unavailable"
            ? "Le serveur vérifie encore ta demande. Nouvelle tentative automatique…"
            : "La demande n'a pas pu être confirmée. Nouvelle tentative automatique…",
        );
      },
    );
  }, [room]);

  useEffect(() => {
    const registered = room.onMessage(
      "joinRequestRegistered",
      (payload: { requestId?: string }) => {
        if (payload?.requestId !== joinRequestId.current) return;
        retryRequestAfterReconnect.current = false;
        setJoinRequestStatus("pending");
        setJoinRequestError(null);
      },
    );
    const rejected = room.onMessage(
      "joinRequestRejected",
      (payload: {
        userId?: string;
        requestId?: string;
        name?: string;
        reason?: string;
      }) => {
        if (
          payload?.userId !== viewerUserId &&
          payload?.requestId !== joinRequestId.current
        ) {
          const who = payload?.name ?? "Ce joueur";
          if (payload?.reason === "no-points") {
            say(`${who} n’a pas de quoi payer l’entrée.`);
          } else if (payload?.reason === "other-match") {
            say(`${who} a déjà payé une autre partie.`);
          } else if (payload?.reason === "account" || payload?.reason === "unavailable") {
            say(`${who} n’a pas pu payer l’entrée.`);
          }
          return;
        }
        retryRequestAfterReconnect.current = false;
        setJoinRequestStatus(payload?.reason === "declined" ? "rejected" : "failed");
        setJoinRequestReason(payload?.reason ?? null);
        setJoinRequestError(
          rejectionText(payload?.reason, Boolean(readLobbySnapshot(room)?.stake.unit)),
        );
      },
    );
    return () => {
      registered();
      rejected();
    };
  }, [room, say, viewerUserId]);

  // Voice/video rides on LiveKit: roles and the roster derive from
  // the server state, the media room joins on arrival (listen by
  // default), and the mic is requested only for players. A LiveKit
  // outage degrades voice and nothing else — the game state itself
  // never touches this module.
  const voice = useLiveKitVoice({
    room,
    snapshot: lobby,
    viewerUserId,
    autoListenOnArrival: true,
  });

  // Nobody is left to hear me: do not keep the microphone open.
  const stopVoice = voice.stop;
  useEffect(() => {
    if (closed) stopVoice();
  }, [closed, stopVoice]);

  // Room events without a dedicated handler (departures, reconnections,
  // approvals, transfers) surface as transient notices. The wildcard
  // subscription also silences the SDK's "not registered" warnings.
  useEffect(() => {
    const playerName = (userId: string): string => {
      const inLobby = lobby?.players.find((p) => p.userId === userId);
      if (inLobby) return inLobby.name;
      const spectator = lobby?.spectators.find((s) => s.userId === userId);
      // Just accepted: the message can come before the new list of players.
      const asking = lobby?.pendingPlayerRequests.find(
        (p) => p.userId === userId,
      );
      return spectator?.name ?? asking?.name ?? "Quelqu’un";
    };

    const unsub = room.onMessage("*", (messageType, payload) => {
      const data = (payload ?? {}) as {
        userId?: string;
        name?: string;
        reason?: string;
      };
      switch (messageType) {
        case "playerLeft":
          playSound("userDisconnected");
          say(
            lobby && isPaid(lobby.stake) && lobby.phase === "playing"
              ? `${data.name ?? playerName(data.userId ?? "")} est parti. Ses ${money(lobby.stake.amount)} restent dans la cagnotte.`
              : `${data.name ?? playerName(data.userId ?? "")} a quitté la table.`,
          );
          break;
        case "playerDisconnected":
          playSound("userDisconnected");
          say(
            `${data.name ?? playerName(data.userId ?? "")} a perdu la connexion.`,
          );
          break;
        case "playerReconnected":
          say(
            data.userId === viewerUserId
              ? "Tu es de retour à la table."
              : `${playerName(data.userId ?? "")} est de retour.`,
          );
          break;
        case "hostTransferred":
          say(
            data.userId === viewerUserId
              ? "Tu es maintenant l’hôte de la table."
              : `${playerName(data.userId ?? "")} est maintenant l’hôte de la table.`,
          );
          break;
        case "joinRequestApproved":
          say(
            data.userId === viewerUserId
              ? "Ta demande est acceptée."
              : `${playerName(data.userId ?? "")} s’assoit à la table.`,
          );
          break;
        case "joinRequestDecisionFailed":
          say("Ta réponse n’est pas passée. Réessaie.");
          break;
        case "countdown": {
          // The host asked to start: hold everyone behind the
          // countdown until the server flips to PLAYING (see gameStarted).
          playSound("startGame");
          setCountdownSeconds(
            (payload as { seconds?: number }).seconds ?? 3,
          );
          break;
        }
        case "countdownCancelled":
          sounds.startGame.stop();
          setCountdownSeconds(null);
          say("Le départ est annulé : la table a changé.");
          break;
        case "startRefused":
          sounds.startGame.stop();
          setCountdownSeconds(null);
          say("Il manque un joueur pour ce partage.");
          break;
        case "gameStarted":
          setCountdownSeconds(null);
          break;
        case "spectatorJoined":
        case "spectatorLeft":
          break; // the frame counts them already
        default:
          break; // chat/game events have their own handlers elsewhere
      }
    });

    // The chat chime can't ride the wildcard above: once a dedicated
    // chatMessage handler exists (RoomChat's), the SDK dispatches the
    // message there only — the "*" subscription never sees it. So the
    // sound registers its own dedicated listener.
    const unsubChat = room.onMessage(
      "chatMessage",
      (message: RoomChatMessage) => {
        if (message.userId && message.userId !== viewerUserId) {
          playSound("message");
        }
      },
    );

    return () => {
      unsub();
      unsubChat();
    };
    // lobby is read through the closure to resolve names; refresh it
    // whenever it changes so notices never show a stale name.
  }, [room, lobby, viewerUserId, say]);

  useEffect(() => {
    const update = () => {
      const next = readLobbySnapshot(room);
      setLobby(next);
      if (next) {
        reconnectAttempts.current = 0;
        if (reconnectTimer.current) clearTimeout(reconnectTimer.current);
        reconnectTimer.current = null;
          setConnectionStatus("connected");
      }
    };
    update();
    // onStateChange is both a signal and an event object; the callable
    // form subscribes and returns an unsubscribe function.
    const unsubscribe = room.onStateChange(update) as unknown as
      | (() => void)
      | { remove: () => void };
    return () => {
      if (typeof unsubscribe === "function") unsubscribe();
      else unsubscribe.remove();
    };
  }, [room]);

  // Opened or closed while they play: the buttons change, so say why.
  const off = lobby?.off.join();
  const offBefore = useRef(off);
  useEffect(() => {
    const before = offBefore.current;
    offBefore.current = off;
    if (off === undefined || before === undefined || before === off) return;
    const changed = TALK.filter((name) => readTalk(off).includes(name) !== readTalk(before).includes(name));
    say(changed.map((name) => TALK_NAMES[name][readTalk(off).includes(name) ? "closed" : "open"]).join(" "));
  }, [off, say]);

  // Join-request chime: someone asked to play — diff the pending list
  // (a map keyed by userId, no "new request" event), ringing once per
  // new face. The first observation only seeds the set: joining a room
  // that already shows pending requests must not replay them all.
  const seenJoinRequests = useRef<Set<string>>(new Set());
  const joinRequestsPrimed = useRef(false);
  useEffect(() => {
    if (!lobby) return;
    const alive = new Set(lobby.pendingPlayerRequests.map((r) => r.userId));
    if (!joinRequestsPrimed.current) {
      joinRequestsPrimed.current = true;
      for (const id of alive) seenJoinRequests.current.add(id);
      return;
    }
    for (const id of alive) {
      if (seenJoinRequests.current.has(id)) continue;
      seenJoinRequests.current.add(id);
      playSound("matchingNotification");
    }
  }, [lobby]);

  useEffect(() => {
    if (!lobby) return;
    const ownPending = lobby.pendingPlayerRequests.find(
      (item) => item.userId === viewerUserId,
    );
    const ownLatestOutcome = lobby.joinRequestResults
      ?.filter((item) => item.userId === viewerUserId)
      .sort((a, b) => b.updatedAt - a.updatedAt)[0];
    if (ownPending?.requestId && ownPending.requestId !== joinRequestId.current) {
      joinRequestId.current = ownPending.requestId;
      window.sessionStorage.setItem(
        `game-arena:join-request:${room.roomId}:${viewerUserId}`,
        ownPending.requestId,
      );
    } else if (!joinRequestId.current && ownLatestOutcome?.requestId) {
      joinRequestId.current = ownLatestOutcome.requestId;
      window.sessionStorage.setItem(
        `game-arena:join-request:${room.roomId}:${viewerUserId}`,
        ownLatestOutcome.requestId,
      );
    }
    if (!joinRequestId.current) return;
    const request = lobby.pendingPlayerRequests.find(
      (item) => item.requestId === joinRequestId.current,
    );
    const result = lobby.joinRequestResults?.find(
      (item) => item.requestId === joinRequestId.current,
    );
    if (request) {
      retryRequestAfterReconnect.current = false;
      setJoinRequestStatus("pending");
      setJoinRequestError(null);
    } else if (result) {
      setJoinRequestStatus(result.status);
      setJoinRequestReason(result.reason);
      setJoinRequestError(
        result.status === "rejected"
          ? rejectionText(result.reason, isPaid(lobby.stake))
          : result.status === "expired"
            ? "Ta demande n’est plus valable."
            : null,
      );
    }
  }, [lobby, room.roomId, viewerUserId]);

  useEffect(() => {
    const requestId = joinRequestId.current;
    if (
      !requestId ||
      (joinRequestStatus !== "submitting" && joinRequestStatus !== "retrying") ||
      connectionStatus !== "connected"
    ) {
      return;
    }
    const reconciled =
      lobby?.pendingPlayerRequests.some((item) => item.requestId === requestId) ||
      lobby?.joinRequestResults?.some((item) => item.requestId === requestId);
    if (reconciled) return;
    if (connectionStatus !== "connected" || !lobby) return;
    const attempt = joinRetryAttempt.current;
    if (attempt >= 8) {
      retryRequestAfterReconnect.current = true;
      setJoinRequestStatus("failed");
      setJoinRequestError(
        "Ta demande n’est pas passée. Vérifie ta connexion.",
      );
      return;
    }
    const delay = Math.min(1_000 * 2 ** attempt, 10_000) + Math.random() * 300;
    const timer = setTimeout(() => {
      joinRetryAttempt.current = attempt + 1;
      setJoinRequestStatus("retrying");
      try {
        room.send("requestJoinAsPlayer", {
        requestId,
        agreed: agreed.current,
      });
      } catch {
        setJoinRequestError("Connexion instable. Nouvelle tentative en cours…");
        setConnectionStatus("degraded");
      }
      // `retrying` is already set after the first attempt; bump a separate
      // dependency so each bounded retry schedules the next backoff step.
      setJoinRetryTick((tick) => tick + 1);
    }, delay);
    joinRetryTimer.current = timer;
    return () => clearTimeout(timer);
  }, [connectionStatus, joinRequestStatus, lobby, room]);

  useEffect(() => {
    const previous = previousConnectionStatus.current;
    previousConnectionStatus.current = connectionStatus;
    const wasUnavailable = previous !== "connected";
    if (
      connectionStatus !== "connected" ||
      !wasUnavailable ||
      joinRequestStatus !== "failed" ||
      !retryRequestAfterReconnect.current
    ) return;
    const requestId = joinRequestId.current;
    if (!requestId) return;
    const reconciled =
      lobby?.pendingPlayerRequests.some((item) => item.requestId === requestId) ||
      lobby?.joinRequestResults?.some((item) => item.requestId === requestId);
    if (reconciled) return;
    joinRetryAttempt.current = 0;
    setJoinRequestStatus("retrying");
    setJoinRequestError("On vérifie ta demande…");
  }, [connectionStatus, joinRequestStatus, lobby]);

  const submitJoinRequest = () => {
    agreed.current = lobby ? termsOf(lobby.stake) : undefined;
    const terminal = ["accepted", "rejected", "cancelled", "expired"].includes(
      joinRequestStatus,
    );
    const requestId = terminal
      ? newId()
      : joinRequestId.current ?? newId();
    joinRequestId.current = requestId;
    window.sessionStorage.setItem(
      `game-arena:join-request:${room.roomId}:${viewerUserId}`,
      requestId,
    );
    joinRetryAttempt.current = 0;
    retryRequestAfterReconnect.current = false;
    setJoinRequestStatus("submitting");
    setJoinRequestError(null);
    setJoinRequestReason(null);
    try {
      room.send("requestJoinAsPlayer", {
        requestId,
        agreed: agreed.current,
      });
    } catch (error) {
      retryRequestAfterReconnect.current = true;
      setJoinRequestStatus("failed");
      console.error("[table]", error);
      setJoinRequestError("Ta demande n’est pas partie.");
    }
  };

  // The price was read and accepted on the list: ask once, unless the terms
  // are no longer the same.
  const askedAtOnce = useRef(false);
  useEffect(() => {
    if (
      askedAtOnce.current ||
      !agreedBefore ||
      !lobby ||
      connectionStatus !== "connected" ||
      joinRequestStatus !== "idle" ||
      termsOf(lobby.stake) !== agreedBefore ||
      lobby.players.some(({ userId }) => userId === viewerUserId)
    ) {
      return;
    }
    askedAtOnce.current = true;
    submitJoinRequest();
  });

  /** Where to go once the seat is given back; the open tables by default. */
  const destination = useRef<string | undefined>(undefined);
  const goAway = useCallback(() => {
    if (destination.current) router.push(destination.current);
    else onLeft();
  }, [onLeft, router]);

  /**
   * Final leave, after the confirmation. The seat is only freed
   * once the server acknowledges the disconnect (`room.leave` resolves
   * then); a lost acknowledgement surfaces as an error with a retry,
   * never a silent optimistic exit.
   */
  const performLeave = useCallback(() => {
    setPendingAction({ kind: "leaving", error: null });
    if (actionTimer.current) clearTimeout(actionTimer.current);
    actionTimer.current = setTimeout(() => {
      setPendingAction((current) =>
        current?.kind === "leaving" && !current.error
          ? {
              kind: "leaving",
              error: "Le serveur ne répond pas.",
            }
          : current,
      );
    }, 8_000);
    room
      .leave(true)
      .then(() => {
        if (actionTimer.current) clearTimeout(actionTimer.current);
        goAway();
      })
      .catch(() => {
        if (actionTimer.current) clearTimeout(actionTimer.current);
        setPendingAction({
          kind: "leaving",
          error: "Le serveur ne répond pas.",
        });
      });
  }, [goAway, room]);

  /**
   * Admin closes the room for everyone, after its own double
   * confirmation. The server broadcasts `roomClosed`, which flips the
   * phase to "closed" and replaces this overlay with the notice — so the
   * UI only moves on once the deletion is real. A lost ack is surfaced.
   */
  const performClose = useCallback(() => {
    setPendingAction({ kind: "closing", error: null });
    if (actionTimer.current) clearTimeout(actionTimer.current);
    try {
      room.send("closeRoom", {});
    } catch (error) {
      console.error("[table]", error);
      setPendingAction({ kind: "closing", error: "Le serveur ne répond pas." });
      return;
    }
    actionTimer.current = setTimeout(() => {
      setPendingAction((current) =>
        current?.kind === "closing" && !current.error
          ? {
              kind: "closing",
              error: "Le serveur ne répond pas.",
            }
          : current,
      );
    }, 8_000);
  }, [room]);

  if (closed) {
    return (
      <TableClosed
        requested={
          lobby?.joinRequestResults?.some(
            (result) =>
              result.userId === viewerUserId && result.reason === "room-closed",
          ) ?? false
        }
        gone={gone}
        removed={removed}
        lostEntry={removed && hadSeat && lobby?.phase === "playing" && isPaid(lobby.stake)}
        roomId={room.roomId}
        paid={
          lobby && isPaid(lobby.stake) && viewerUserId !== ""
            ? { stake: lobby.stake, received: lobby.stake.payouts[viewerUserId] ?? 0, seated: hadSeat }
            : undefined
        }
        won={
          viewerUserId !== "" &&
          lobby?.hostUserId !== viewerUserId &&
          (room.state as { winnerUserId?: string }).winnerUserId ===
            viewerUserId
        }
        onTables={() => {
          clearRoomSession(room.roomId);
          onLeft();
        }}
        onLeave={() => clearRoomSession(room.roomId)}
      />
    );
  }

  if (!lobby) return <GameLoading text="On rejoint la table…" />;

  const role: MatchRole = lobby.players.some((p) => p.userId === viewerUserId)
    ? lobby.hostUserId === viewerUserId
      ? "admin"
      : "player"
    : lobby.pendingPlayerRequests.some((r) => r.userId === viewerUserId)
      ? "pending"
      : "spectator";

  // Anonymous viewers watch only, and once the match has started only a seat
  // left behind can be taken: the server refuses the rest, so the button must
  // not tease.
  const canAsk =
    viewerUserId !== "" &&
    role === "spectator" &&
    (((lobby.phase === "waiting" || lobby.phase === "ready") &&
      lobby.players.length < lobby.targetPlayers) ||
      seatsToTakeOver({
        ...lobby,
        players: lobby.players.length,
        unit: lobby.stake.unit,
      }) > 0);

  return (
    <RoomContext.Provider value={voice.mediaRoom ?? undefined}>
      <MatchContext
        value={{
          room,
          gameId,
          viewerUserId,
          lobby,
          askedOnList: Boolean(agreedBefore) && lobby !== null && termsOf(lobby.stake) === agreedBefore,
          role,
          voice,
          notice,
          countdown: countdownSeconds,
          connection: {
            status: connectionStatus,
            retry: () => void recoverConnection(true),
          },
          request: {
            status: joinRequestStatus,
            error: joinRequestError,
            reason: joinRequestReason,
            submit: canAsk ? submitJoinRequest : undefined,
            wanted: joinMode === "play",
            cancel: () => room.send("cancelJoinRequest", {}),
          },
          pending: pendingAction && {
            ...pendingAction,
            retry:
              pendingAction.kind === "leaving" ? performLeave : performClose,
            giveUp:
              pendingAction.kind === "leaving"
                ? goAway
                : () => setPendingAction(null),
          },
          leave: (href) => {
            destination.current = href;
            intentionalLeave.current = true;
            clearRoomSession(room.roomId);
            performLeave();
          },
          close: performClose,
        }}
      >
        {children}
      </MatchContext>

      {/* Mounted for as long as the media room is: hearing the others must
          never depend on what the frame shows. */}
      {voice.mediaRoom && !lobby.off.includes("voice") && <RoomAudioRenderer />}
    </RoomContext.Provider>
  );
}

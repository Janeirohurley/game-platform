"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import type { Room } from "@colyseus/sdk";

import ArcadeShell from "@/components/arcade-shell";
import { GameLoading } from "@/components/game-frame/game-loading";
import {
  createRoom,
  fetchRealtimeToken,
  getRealtimeClient,
  joinRoom,
  reconnectRoom,
  useMatchList,
  waitForRoomReady,
  watchRoom,
} from "@/lib/realtime";
import {
  clearRoomSession,
  persistRoomSession,
  readRoomIdFromUrl,
  readRoomSession,
} from "@/lib/realtime/session-url";
import { isAuthRequiredError, sortFailure } from "@/lib/realtime/failure";
import { openVariants, variantOf } from "@/lib/games/registry";
import { useLiveRooms } from "@/lib/realtime/live-rooms";
import { rankQuickPlayCandidates } from "@/lib/realtime/quick-play";
import {
  INTENT_EVENT,
  saveNotice,
  takeBack,
  takeIntent,
} from "@/lib/realtime/intent";
import { forgetSeat } from "@/lib/realtime/use-seat";
import { clearLaunch, readLaunch } from "@/lib/games/launch";
import type { PaidStake } from "@/lib/games/paid";
import type { Launch } from "@/lib/games/setup";

import { NetWindow, type NetAction } from "./net-window";
import { OnlineMatch } from "./online-match";
import { SignInCard } from "./sign-in-card";
import { TableList } from "./table-list";

/**
 * « Tables ouvertes », the online entry point of EVERY game: quick play, the
 * tables of the others, and the match once seated.
 *
 * Everything here is driven by the games registry; nothing is game-specific.
 * A new table is prepared on `/games/<slug>/prepare` and opened here.
 */

export interface PlayOnlineProps {
  gameId: string;
  viewerUserId: string;
  /**
   * Table sizes this game accepts, from the registry. The server holds
   * the same list and is the authority; offering a size it refuses would
   * only fail at creation, so these two must agree.
   */
  allowedPlayerCounts: readonly number[];
  /** The paid matches are open. */
  paidOpen: boolean;
}

/** Started or full since the list was drawn. */
const SEAT_TAKEN = [4010, 4011];

type PendingJoin = {
  roomId: string;
  mode: "play" | "watch";
  /** The price the player said yes to, before the table opened. */
  agreed?: string;
};

/** One try which got no seat: what to say, and how to do the same again. */
interface Try {
  action: NetAction;
  retry: () => void;
  /** The button which started it, in the list: the focus goes back there. */
  press: string;
  /** To watch instead, when the server allows it. */
  roomId?: string;
  paid?: boolean;
  /** Where « Fermer » leads; by default the list stays. */
  onClose?: () => void;
}

export function PlayOnline({
  gameId,
  viewerUserId,
  allowedPlayerCounts,
  paidOpen,
}: PlayOnlineProps) {
  const router = useRouter();
  const [room, setRoom] = useState<Room | null>(null);
  const [pendingJoin, setPendingJoin] = useState<PendingJoin | null>(null);
  const [creating, setCreating] = useState(false);
  const [restoring, setRestoring] = useState(false);
  /** Bot-seating progress while a freshly created table is prepared. */
  const [seating, setSeating] = useState<{
    requested: number;
    seated: number;
  } | null>(null);
  /** Said by the server, above the list. */
  const [refusal, setRefusal] = useState<{ text: string; roomId?: string } | null>(null);
  /** No answer: a window, until the player closes it or tries again. */
  const [silence, setSilence] = useState<(Try & { offline: boolean; again: boolean }) | null>(null);
  /** This try follows one the server did not answer. */
  const secondTry = useRef(false);
  const [askSignIn, setAskSignIn] = useState(false);
  const [agreed, setAgreed] = useState<string>();

  const matchList = useMatchList(gameId);

  const counts = useMemo(
    () => [...allowedPlayerCounts].sort((a, b) => a - b),
    [allowedPlayerCounts],
  );
  /** Quick play opens the SMALLEST table: the fastest one to fill. */
  const smallestTable = counts[0] ?? 2;

  const fail = useCallback((error: unknown, tried: Try) => {
    const failure = sortFailure(error);
    const again = secondTry.current;
    secondTry.current = false;
    if (failure.kind === "refused") {
      setRefusal({ text: failure.text, roomId: failure.canWatch ? tried.roomId : undefined });
    } else {
      const offline = failure.kind === "offline";
      setSilence({ ...tried, offline, again: again && !offline });
    }
    return failure;
  }, []);

  // ------------------------------------------------------------------
  // Refresh survival: the URL carries the room id, sessionStorage the
  // reconnection token. On mount, restore instead of bouncing the viewer
  // back to the list — the server kept their seat (grace window).
  // ------------------------------------------------------------------
  const restoredForRef = useRef<string | null>(null);
  const restore = useCallback(
    async function restoreTable(urlRoomId: string) {
      setRestoring(true);
      try {
        const session = readRoomSession(urlRoomId);
        const mode = session?.mode ?? "watch";
        const joined = session
          ? // 1) Preferred: full reconnection (same seat, same role).
            await reconnectRoom(session.reconnectionToken).catch(() =>
              // 2) Fallback: fresh join; the server reclaims the seat
              //    for the same userId or applies its own rules.
              mode === "watch"
                ? watchRoom(urlRoomId)
                : joinRoom(gameId, urlRoomId, mode),
            )
          : // Guest or shared link without a stored session: watch.
            await watchRoom(urlRoomId);
        persistRoomSession(joined, mode);
        setRoom(joined);
      } catch (restoreError) {
        const failure = fail(restoreError, {
          action: "join",
          press: "quick",
          retry: () => void restoreTable(urlRoomId),
          onClose: () => clearRoomSession(urlRoomId),
        });
        if (failure.kind === "refused") {
          // Room gone (closed, disposed) or session expired: clean slate.
          clearRoomSession(urlRoomId);
          if (failure.code === 522) setRefusal({ text: "Cette table n’existe plus. Voici les autres." });
        }
      } finally {
        setRestoring(false);
      }
    },
    [fail, gameId],
  );
  useEffect(() => {
    const urlRoomId = readRoomIdFromUrl();
    if (!urlRoomId || restoredForRef.current === urlRoomId) return;
    restoredForRef.current = urlRoomId;
    void restore(urlRoomId);
    // Mount only: re-running this would fight the live room state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ------------------------------------------------------------------
  // Joining an existing table.
  // ------------------------------------------------------------------
  const joinExisting = useCallback(
    async (join: PendingJoin): Promise<Room> => {
      // Watching works without an account (guest token); playing needs
      // one — the server must know who it seats.
      const joined =
        join.mode === "watch"
          ? await watchRoom(join.roomId)
          : await getRealtimeClient().joinById(join.roomId, {
              token: await fetchRealtimeToken(),
              mode: "play",
            });
      persistRoomSession(joined, join.mode);
      return joined;
    },
    [],
  );

  const handleJoin = useCallback(
    function joinTable(join: PendingJoin, asked = false) {
      setRefusal(null);
      setAgreed(join.agreed);
      if (join.agreed) {
        // A new yes to the price, not the end of an older request.
        window.sessionStorage.removeItem(
          `game-arena:join-request:${join.roomId}:${viewerUserId}`,
        );
      }
      setPendingJoin(join);
      void (async () => {
        try {
          setRoom(await joinExisting(join));
        } catch (joinError) {
          if (isAuthRequiredError(joinError)) {
            setAskSignIn(true);
            setPendingJoin(null);
            return;
          }
          const failure = fail(joinError, {
            action: "join",
            press: `${join.mode}:${join.roomId}`,
            roomId: join.mode === "play" ? join.roomId : undefined,
            retry: () => joinTable(join, asked),
            onClose: () => {
              const back = asked ? takeBack(join.roomId) : null;
              if (back) router.replace(back);
            },
          });
          // Chosen on another page: the answer goes back there.
          const back = asked && failure.kind === "refused" ? takeBack(join.roomId) : null;
          if (back && failure.kind === "refused") {
            saveNotice(
              SEAT_TAKEN.includes(failure.code) && join.mode === "play"
                ? "Cette place vient d’être prise."
                : failure.text,
            );
            router.replace(back);
            return;
          }
        }
        setPendingJoin(null);
      })();
    },
    [fail, joinExisting, router, viewerUserId],
  );

  // Coming from « Parties » or from the way back to a match: that table, once.
  useEffect(() => {
    const follow = () => {
      const intent = takeIntent();
      if (intent) handleJoin(intent, true);
    };
    follow();
    window.addEventListener(INTENT_EVENT, follow);
    return () => window.removeEventListener(INTENT_EVENT, follow);
  }, [handleJoin]);

  // ------------------------------------------------------------------
  // Creating a table.
  // ------------------------------------------------------------------
  const openTable = useCallback(
    async (
      count: number,
      botCount: number,
      settings: Record<string, unknown> = {},
      entry?: PaidStake,
    ): Promise<Room> => {
      // At least one human seat always stays: the creator's own.
      const seatedBots = Math.min(Math.max(0, botCount), Math.max(0, count - 1));
      const joined = await createRoom(gameId, count, seatedBots, entry);
      persistRoomSession(joined, "play");
      // Don't drop the creator onto an empty board: hold the
      // "préparation" screen until the server has seated the bots, with
      // a bounded wait so a slow pool never blocks entry.
      if (seatedBots > 0) {
        setSeating({ requested: seatedBots, seated: 0 });
        try {
          await waitForRoomReady(joined, (payload) =>
            setSeating({
              requested: payload?.requested ?? seatedBots,
              seated: payload?.seated ?? 0,
            }),
          );
        } finally {
          setSeating(null);
        }
      } else {
        // Same reason, without bots: wait for the lobby to exist server
        // side before rendering a board that has no state yet.
        await waitForRoomReady(joined);
      }
      // The room checks each value, and that the sender is its host.
      if (Object.keys(settings).length > 0) {
        joined.send("updateLobbySettings", settings);
      }
      return joined;
    },
    [gameId],
  );

  const startCreation = useCallback(
    function create(launch: Launch) {
      const { players, bots, options, stake } = launch;
      if (viewerUserId === "") {
        setAskSignIn(true);
        return;
      }
      setRefusal(null);
      setCreating(true);
      void (async () => {
        try {
          setRoom(
            await openTable(players, stake ? 0 : bots, options, stake),
          );
        } catch (createError) {
          setSeating(null);
          if (isAuthRequiredError(createError)) {
            setAskSignIn(true);
            return;
          }
          fail(createError, {
            action: "open",
            press: "open",
            paid: Boolean(stake),
            retry: () => create(launch),
          });
        } finally {
          setCreating(false);
        }
      })();
    },
    [fail, openTable, viewerUserId],
  );

  // Coming from "Prépare ta partie": open that table, once.
  useEffect(() => {
    const launch = readLaunch(gameId);
    if (launch?.way !== "online" || readRoomIdFromUrl()) return;
    clearLaunch(gameId);
    // Handed over once by the browser storage, it cannot be derived.
    startCreation(launch);
  }, [gameId, startCreation]);

  // ------------------------------------------------------------------
  // Quick play — the one gesture this platform was missing.
  //
  // Deliberately NOT Colyseus' `joinOrCreate`. That call picks any
  // unlocked room of the type, including one already PLAYING, and this
  // server refuses a player there (`ServerError 4010`) from inside
  // `onJoin` — the SDK surfaces the error instead of trying the next
  // room, so quick play would fail exactly when tables exist. Choosing
  // here, from the live listing we already poll, keeps the decision
  // where the phase and the seat count are visible.
  //
  // The listing is a snapshot up to 5s old, so the chosen table may be
  // gone by the time we dial it: falling back to opening our own is part
  // of the normal path, not error handling.
  // ------------------------------------------------------------------
  const { closedVariants } = useLiveRooms();
  const quickPlay = useCallback(function play() {
    if (viewerUserId === "") {
      setAskSignIn(true);
      return;
    }
    setRefusal(null);

    // A price is never paid by surprise, nor are other rules than the usual ones.
    const rules = variantOf(gameId);
    const usual = rules && openVariants(rules, gameId, closedVariants).initial;
    const candidates = rankQuickPlayCandidates(matchList.rooms).filter(
      (room) =>
        !room.metadata?.stake && (!rules || (room.metadata?.variant || rules.initial) === usual),
    );

    setPendingJoin(
      candidates[0] ? { roomId: candidates[0].roomId, mode: "play" } : null,
    );
    setCreating(candidates.length === 0);

    void (async () => {
      try {
        for (const candidate of candidates) {
          try {
            setRoom(
              await joinExisting({ roomId: candidate.roomId, mode: "play" }),
            );
            return;
          } catch (joinError) {
            // No account: stop here, the card is the answer.
            if (isAuthRequiredError(joinError)) {
              setAskSignIn(true);
              return;
            }
            // Table filled up or vanished between two polls: next one.
          }
        }
        setPendingJoin(null);
        setCreating(true);
        setRoom(await openTable(smallestTable, 0));
      } catch (quickError) {
        if (isAuthRequiredError(quickError)) {
          setAskSignIn(true);
          return;
        }
        fail(quickError, { action: "open", press: "quick", retry: play });
      } finally {
        setPendingJoin(null);
        setCreating(false);
      }
    })();
  }, [closedVariants, fail, gameId, joinExisting, matchList.rooms, openTable, smallestTable, viewerUserId]);

  // ------------------------------------------------------------------
  // Render.
  // ------------------------------------------------------------------
  const leaveRoom = useCallback(() => {
    if (room) {
      clearRoomSession(room.roomId);
      forgetSeat(room.roomId);
      const back = takeBack(room.roomId);
      if (back) {
        router.push(back);
        return;
      }
    }
    secondTry.current = false;
    setRoom(null);
    setPendingJoin(null);
    setCreating(false);
    matchList.refresh();
  }, [matchList, room, router]);

  if (room) {
    return (
      <OnlineMatch
        room={room}
        gameId={gameId}
        viewerUserId={viewerUserId}
        agreed={agreed}
        joinMode={readRoomSession(room.roomId)?.mode ?? "play"}
        onRoomReconnected={setRoom}
        onLeft={leaveRoom}
      />
    );
  }

  if (restoring || pendingJoin || creating) {
    return (
      <GameLoading
        text={
          restoring
            ? "On te remet à ta table…"
            : pendingJoin
              ? "On rejoint la table…"
              : seating
                ? `Les ordinateurs s’installent (${seating.seated} sur ${seating.requested})…`
                : "On ouvre ta table…"
        }
      />
    );
  }

  return (
    <ArcadeShell>
      <TableList
        gameId={gameId}
        rooms={matchList.rooms}
        loading={matchList.loading}
        listError={matchList.error}
        refusal={refusal?.text ?? null}
        onWatchInstead={
          refusal?.roomId ? () => handleJoin({ roomId: refusal.roomId!, mode: "watch" }) : undefined
        }
        onCloseRefusal={() => setRefusal(null)}
        onQuickPlay={quickPlay}
        paidOpen={paidOpen}
        onAsk={(roomId, terms) => {
          if (terms !== undefined && viewerUserId === "") setAskSignIn(true);
          else handleJoin({ roomId, mode: "play", agreed: terms });
        }}
        signedIn={viewerUserId !== ""}
        onWatch={(roomId) => handleJoin({ roomId, mode: "watch" })}
      />
      {silence && (
        <NetWindow
          gameId={gameId}
          action={silence.action}
          offline={silence.offline}
          again={silence.again}
          paid={silence.paid}
          onRetry={() => {
            secondTry.current = !silence.offline;
            setSilence(null);
            silence.retry();
          }}
          onClose={() => {
            setSilence(null);
            silence.onClose?.();
            // The list was off the screen during the try: its button is a new one.
            requestAnimationFrame(() =>
              document.querySelector<HTMLElement>(`[data-press="${silence.press}"]`)?.focus(),
            );
          }}
        />
      )}
      {askSignIn && <SignInCard onClose={() => setAskSignIn(false)} />}
    </ArcadeShell>
  );
}

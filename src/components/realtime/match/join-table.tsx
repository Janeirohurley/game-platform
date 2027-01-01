"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { Room } from "@colyseus/sdk";

import ArcadeShell from "@/components/arcade-shell";
import {
  CardButton,
  CardLink,
  FrameCard,
} from "@/components/game-frame/frame-card";
import { GameLoading } from "@/components/game-frame/game-loading";
import { gameName, getGameBySlug } from "@/lib/games/registry";
import { forgetSeat } from "@/lib/realtime/use-seat";
import { joinRoom, reconnectRoom, watchRoom } from "@/lib/realtime";
import {
  clearRoomSession,
  persistRoomSession,
  readRoomSession,
} from "@/lib/realtime/session-url";

import { OnlineMatch } from "./online-match";
import { SignInCard } from "./sign-in-card";

type Mode = "play" | "watch";

/**
 * Where an invitation link lands: ask for a seat, or watch without an
 * account. A reload takes the same place back.
 */
export function JoinTable({
  gameId,
  roomId,
  closed: closedAtFirst,
  viewerUserId,
}: {
  gameId: string;
  roomId: string;
  /** The table is no longer in the list of the game server. */
  closed: boolean;
  viewerUserId: string;
}) {
  const router = useRouter();
  const [seat, setSeat] = useState<{ room: Room; mode: Mode } | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [closed, setClosed] = useState(closedAtFirst);
  const [askSignIn, setAskSignIn] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const session = readRoomSession(roomId);
      if (!session) return setBusy(false);
      try {
        const { mode } = session;
        const room = await reconnectRoom(session.reconnectionToken).catch(
          () => enter(gameId, roomId, mode),
        );
        if (cancelled) {
          void room.leave();
          return;
        }
        persistRoomSession(room, mode);
        setSeat({ room, mode });
      } catch {
        clearRoomSession(roomId);
        if (!cancelled) setError("Tu n’es plus à cette table. Réessaie.");
      } finally {
        if (!cancelled) setBusy(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [gameId, roomId]);

  const join = async (mode: Mode) => {
    if (mode === "play" && viewerUserId === "") {
      setAskSignIn(true);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const room = await enter(gameId, roomId, mode);
      persistRoomSession(room, mode);
      setSeat({ room, mode });
    } catch (joinError) {
      clearRoomSession(roomId);
      const message = joinError instanceof Error ? joinError.message : "";
      if (/not found/i.test(message)) setClosed(true);
      else setError(message || "Impossible de rejoindre cette table.");
    } finally {
      setBusy(false);
    }
  };

  if (seat) {
    return (
      <OnlineMatch
        room={seat.room}
        gameId={gameId}
        viewerUserId={viewerUserId}
        joinMode={seat.mode}
        onRoomReconnected={(room) => setSeat({ ...seat, room })}
        onLeft={() => {
          clearRoomSession(roomId);
          forgetSeat(roomId);
          router.push(`/games/${gameId}/play`);
        }}
      />
    );
  }

  if (busy) return <GameLoading text="On rejoint la table…" />;

  const game = getGameBySlug(gameId);
  return (
    <ArcadeShell>
      {askSignIn ? (
        <SignInCard onClose={() => setAskSignIn(false)} />
      ) : closed ? (
        <FrameCard
          title="Cette table est fermée"
          actions={
            <>
              <CardLink main href={`/games/${gameId}/prepare?mode=online`}>
                Ouvrir une table
              </CardLink>
              <CardLink href={`/games/${gameId}/play`}>
                Voir les autres tables
              </CardLink>
            </>
          }
        >
          {`${game ? gameName(game) : gameId}. Demande un nouveau lien à ton ami, ou ouvre ta table et invite-le.`}
        </FrameCard>
      ) : (
        <FrameCard
          title="Une table t’attend"
          actions={
            <>
              <CardButton main onClick={() => void join("play")}>
                Demander à jouer
              </CardButton>
              <CardButton onClick={() => void join("watch")}>
                Regarder
              </CardButton>
              <CardLink href={`/games/${gameId}/play`}>
                Voir les autres tables
              </CardLink>
            </>
          }
        >
          {error ? (
            <span role="alert" className="font-semibold text-[#a51d12]">
              {error}
            </span>
          ) : (
            `${game ? gameName(game) : gameId}. L’hôte doit t’accepter pour jouer. Regarder est libre, sans compte.`
          )}
        </FrameCard>
      )}
    </ArcadeShell>
  );
}

const enter = (gameId: string, roomId: string, mode: Mode) =>
  mode === "watch" ? watchRoom(roomId) : joinRoom(gameId, roomId, mode);

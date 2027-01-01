"use client";

import { useEffect, useState } from "react";
import type { Room } from "@colyseus/sdk";

import { GameLoading } from "@/components/game-frame/game-loading";
import type { LudoPlayerView } from "@/lib/realtime/types";

import { readVariant } from "../data/track";
import { OnlineLudoPlay, type ServerLudoSnapshot } from "./online-ludo-play";

function readState(room: Room): ServerLudoSnapshot | null {
  const state = room.state as unknown as
    | {
        gameId: string;
        gameName: string;
        minPlayers: number;
        maxPlayers: number;
        targetPlayers: number;
        phase: string;
        hostUserId: string;
        players: Map<string, LudoPlayerView>;
        currentTurn: string;
        diceValue: number;
        turnDeadline: number;
        turnDurationMs?: number;
        winnerUserId: string;
        variant?: string;
      }
    | undefined;

  // The join handshake resolves before the first full state frame may
  // have arrived — guard against the half-decoded state instead of
  // crashing on `players.values()`.
  if (!state?.players) return null;

  return {
    gameId: state.gameId,
    gameName: state.gameName,
    minPlayers: state.minPlayers,
    maxPlayers: state.maxPlayers,
    targetPlayers: state.targetPlayers,
    phase: state.phase as ServerLudoSnapshot["phase"],
    hostUserId: state.hostUserId,
    players: [...state.players.values()].map((player) => ({
      ...player,
      pieces: player.pieces?.map((piece) => ({ ...piece })) ?? [],
    })),
    currentTurn: state.currentTurn,
    diceValue: state.diceValue,
    turnDeadline: state.turnDeadline,
    turnDurationMs: state.turnDurationMs ?? 0,
    winnerUserId: state.winnerUserId,
    variant: readVariant(state.variant),
  };
}

/** Reads the state of a Ludo table for the board. */
export function LudoRoomView({
  room,
  viewerUserId,
}: {
  room: Room;
  viewerUserId: string;
}) {
  const [game, setGame] = useState<ServerLudoSnapshot | null>(() =>
    readState(room),
  );

  useEffect(() => {
    const update = () => setGame(readState(room));
    update();
    // onStateChange is both a signal and an event object; the callable
    // form subscribes and returns an unsubscribe function.
    const unsubscribe = room.onStateChange(update) as unknown as
      | (() => void)
      | { remove: () => void };
    // The first state frame may arrive before this subscription — poll
    // briefly until a decodable snapshot shows up.
    let waitForState = 0;
    let stopPolling = 0;
    if (readState(room) === null) {
      waitForState = window.setInterval(() => {
        const next = readState(room);
        if (next) {
          window.clearInterval(waitForState);
          setGame(next);
        }
      }, 100);
      stopPolling = window.setTimeout(
        () => window.clearInterval(waitForState),
        5_000,
      );
    }
    return () => {
      if (typeof unsubscribe === "function") unsubscribe();
      else unsubscribe.remove();
      window.clearInterval(waitForState);
      window.clearTimeout(stopPolling);
    };
  }, [room]);

  if (!game) return <GameLoading />;
  return (
    <OnlineLudoPlay room={room} snapshot={game} viewerUserId={viewerUserId} />
  );
}

"use client";

import { useEffect, useState } from "react";
import { Mic, MicOff } from "lucide-react";

import { SidePanel } from "@/components/game-frame/game-frame";
import type { FramePlayer } from "@/components/game-frame/player-label";
import { Pawn } from "@/components/pawn";
import type {
  RoomVoiceController,
  VoiceStatus,
} from "@/lib/realtime/use-livekit-voice";

const VOICE_STATUS: Record<VoiceStatus, string> = {
  off: "arrêté",
  connecting: "en connexion",
  connected: "connecté",
  denied: "micro bloqué",
  unavailable: "pas de micro",
  error: "en erreur",
};

export interface PanelPlayer extends FramePlayer {
  micText: string;
  /** Host only: cuts or gives back the micro of this player. */
  onMute?: () => void;
  /** Another person, seen by someone with an account. */
  onReport?: () => void;
}

/** Everyone at the table, with their micro. */
export function PlayersPanel({
  players,
  spectators,
  startedAt,
  voice,
  onClose,
}: {
  players: PanelPlayer[];
  spectators: string[];
  startedAt: number;
  /** Null while nobody can speak at this table. */
  voice: RoomVoiceController | null;
  onClose: () => void;
}) {
  return (
    <SidePanel title="Joueurs" onClose={onClose}>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-3">
        <ul className="flex flex-col gap-2">
          {players.map((player) => {
            const Icon = player.micMuted === false ? Mic : MicOff;
            return (
              <li key={player.id} className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[#33207a]">
                  <Pawn color={player.color} className="h-[78%]" />
                </span>
                <p className="min-w-0 flex-1 basis-24 leading-tight">
                  <span className="block truncate font-bold">
                    {player.name}
                    {player.host && (
                      <span className="font-normal"> · hôte</span>
                    )}
                  </span>
                  <span className="text-sm text-[#5d5679]">
                    {player.micText}
                  </span>
                </p>
                <span className="ml-auto flex shrink-0 gap-2 empty:hidden">
                  {player.onMute && (
                    <button
                      type="button"
                      onClick={player.onMute}
                      aria-label={
                        player.micMuted
                          ? `Rendre son micro à ${player.name}`
                          : `Couper le micro de ${player.name}`
                      }
                      className="flex min-h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border-2 border-[#d8d2e6] bg-white px-2.5 text-sm font-semibold outline-[#5b3fd0] hover:border-[#a79fc9] focus-visible:outline-3"
                    >
                      <Icon aria-hidden strokeWidth={2.4} className="size-4" />
                      {player.micMuted ? "Rendre" : "Couper"}
                    </button>
                  )}
                  {player.onReport && (
                    <button
                      type="button"
                      onClick={player.onReport}
                      aria-label={`Signaler ${player.name}`}
                      className="min-h-11 cursor-pointer rounded-xl px-1.5 text-sm font-semibold text-[#5b3fd0] outline-[#5b3fd0] hover:underline focus-visible:outline-3"
                    >
                      Signaler
                    </button>
                  )}
                </span>
              </li>
            );
          })}
        </ul>

        {spectators.length > 0 && (
          <p className="mt-4 text-[15px]">
            <strong>
              {spectators.length > 1
                ? `${spectators.length} personnes regardent :`
                : "1 personne regarde :"}
            </strong>{" "}
            {spectators.join(", ")}
          </p>
        )}

        {startedAt > 0 && <Elapsed startedAt={startedAt} />}

        {voice && <VoiceDetails voice={voice} />}
      </div>
    </SidePanel>
  );
}

function Elapsed({ startedAt }: { startedAt: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1_000);
    return () => window.clearInterval(id);
  }, []);

  const seconds = Math.max(0, Math.floor((now - startedAt) / 1_000));
  return (
    <p className="mt-4 text-[15px]">
      Partie commencée depuis{" "}
      <span className="tabular-nums">
        {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
      </span>
    </p>
  );
}

/** What a player reads out when they hear nothing. */
function VoiceDetails({ voice }: { voice: RoomVoiceController }) {
  const { status, diagnostics } = voice;

  return (
    <details className="mt-4 rounded-xl bg-[#efeaf8] text-sm">
      <summary className="cursor-pointer rounded-xl px-3 py-2.5 font-semibold outline-[#5b3fd0] focus-visible:outline-3">
        Un problème de son ?
      </summary>
      <div className="flex flex-col gap-2 px-3 pb-3 break-words">
        <p>
          Son {VOICE_STATUS[status]}. Micro{" "}
          {diagnostics.micAttached ? "capté" : "non capté"}.{" "}
          {diagnostics.peers.length === 0
            ? "Personne d’autre n’est connecté au son."
            : `Autres connectés : ${diagnostics.peers.length}.`}
        </p>
        {diagnostics.peers.map((peer) => (
          <p key={peer.sessionId} className="text-xs">
            {peer.sessionId} : {peer.connectionState}, {peer.signalingState}
            {peer.publishing && ", micro ouvert"}
          </p>
        ))}
        <ol className="flex flex-col gap-0.5 text-xs">
          {diagnostics.events.length === 0 ? (
            <li>Aucun événement.</li>
          ) : (
            diagnostics.events.map((event, index) => (
              <li key={`${index}-${event}`}>{event}</li>
            ))
          )}
        </ol>
      </div>
    </details>
  );
}

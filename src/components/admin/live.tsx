import type { AdminRealtimeRoom } from "@/lib/admin/realtime-rooms";
import { cn } from "cn";
import type { Tone } from "./ui";

const STATES: Record<string, { label: string; tone: Tone }> = {
  waiting: { label: "Attend un joueur", tone: "yellow" },
  ready: { label: "Prête", tone: "mauve" },
  playing: { label: "En jeu", tone: "green" },
  finished: { label: "Finie", tone: "grey" },
  closed: { label: "Fermée", tone: "grey" },
};

export const tableState = (room: AdminRealtimeRoom) =>
  STATES[room.phase] ?? { label: room.phase || "Inconnu", tone: "grey" as const };

/** « 3 sur 4 »: the seats the host opened, not the most the game allows. */
export const seats = (room: AdminRealtimeRoom) =>
  `${room.players} sur ${room.targetPlayers || room.maxPlayers || "?"}`;

export function ServerDot({ ok, className }: { ok: boolean; className?: string }) {
  return (
    <span aria-hidden className={cn("size-3 shrink-0 rounded-full", ok ? "bg-[#12a35a]" : "bg-[#e23a2b]", className)} />
  );
}

export const answers = (ok: boolean) => (ok ? "répond" : "ne répond pas");

"use client";

import { useState } from "react";

import { AdminIcon } from "@/components/admin/icons";
import { Alone, CutThread } from "@/components/errors/art";
import { CardButton, CardLink, FrameCard } from "@/components/game-frame/frame-card";
import { deviceWay } from "@/lib/games/setup";
import { gameName, getGameBySlug } from "@/lib/games/registry";
import { atGame } from "@/lib/previews/preview";
import { useOnline } from "@/lib/use-online";
import { cn } from "cn";

/** What was being done when nobody answered. */
export type NetAction = "open" | "join" | "ask";

const TITLES: Record<NetAction, string> = {
  open: "Ta table ne s’est pas ouverte",
  join: "Tu n’as pas pu rejoindre la table",
  ask: "Ta demande n’est pas partie",
};

const LINE = "mt-3.5 flex items-center gap-2.5 rounded-[14px] px-3.5 py-2.5 text-[15.5px] leading-[21px]";
const GREEN = "bg-[#e2f5ea] text-[#0a5a31]";

/** The request for a seat got no answer: what the network was then stays said. */
export function AskFailed(props: Pick<Parameters<typeof NetWindow>[0], "gameId" | "again" | "paid" | "onRetry" | "onClose">) {
  const [offline] = useState(() => !navigator.onLine);
  return <NetWindow {...props} action="ask" offline={offline} />;
}

/**
 * The game server did not answer, or there is no network. Nothing starts by
 * itself: the player presses « Réessayer ».
 */
export function NetWindow({
  gameId,
  action,
  offline,
  again,
  paid,
  onRetry,
  onClose,
}: {
  gameId: string;
  action: NetAction;
  offline: boolean;
  /** The second try failed too. */
  again?: boolean;
  /** An entry may have left. */
  paid?: boolean;
  onRetry: () => void;
  onClose: () => void;
}) {
  const online = useOnline();
  const game = getGameBySlug(gameId);
  const way = !offline && game ? deviceWay(game) : null;

  return (
    <FrameCard
      art={offline ? <Alone /> : <CutThread />}
      title={offline ? "Tu n’as pas de réseau" : again ? "Toujours pas de réponse" : TITLES[action]}
      onClose={onClose}
      actions={
        <>
          <CardButton main onClick={onRetry}>
            Réessayer
          </CardButton>
          {way && (!paid || again) && (
            <CardLink tone="mauve" href={`/games/${gameId}/prepare?mode=${way.id}`}>
              {way.label}
            </CardLink>
          )}
          <CardButton tone="link" onClick={onClose}>
            Fermer
          </CardButton>
        </>
      }
    >
      {offline
        ? "Vérifie ton Wi-Fi ou tes données mobiles."
        : again
          ? `Attends quelques minutes, puis réessaie.${way && game ? ` En attendant, tu peux jouer ${atGame(game.slug) ?? `à ${gameName(game)}`} sans le serveur.` : ""}`
          : `Le serveur de jeu n’a pas répondu.${paid ? "" : " Ton réseau est peut-être faible, ou le serveur redémarre."}`}
      {paid && (
        <span className={cn(LINE, GREEN, "text-left font-semibold")}>
          <AdminIcon name="points" />
          Si tes points sont partis, ils reviennent tout seuls.
        </span>
      )}
      {offline && (
        <span role="status" className={cn(LINE, "justify-center font-bold", online ? GREEN : "bg-[#fff0bf] text-[#5c3e00]")}>
          <i aria-hidden className={cn("size-2.5 rounded-full", online ? "bg-[#12a35a]" : "bg-[#b87c00] motion-safe:animate-pulse")} />
          {online ? "Le réseau est revenu" : "On attend le retour du réseau…"}
        </span>
      )}
    </FrameCard>
  );
}

"use client";

import { ARCADE_FONTS } from "@/components/arcade-fonts";
import {
  CardButton,
  CardLink,
  FrameCard,
} from "@/components/game-frame/frame-card";
import { cn } from "cn";

/** The table is over for good: nobody can come back to it. */
export function TableClosed({
  requested,
  gone,
  won,
  onTables,
  onLeave,
}: {
  /** The viewer was still waiting for an answer. */
  requested: boolean;
  /** The server lost the table, nobody closed it. */
  gone: boolean;
  /** The host gave up against the viewer. */
  won: boolean;
  onTables: () => void;
  /** Before going elsewhere. */
  onLeave: () => void;
}) {
  return (
    <main
      lang="fr"
      className={cn(ARCADE_FONTS, "fixed inset-0 bg-[#33207a]")}
    >
      <FrameCard
        title={gone ? "Cette table n’existe plus" : "La table est fermée"}
        actions={
          <>
            <CardButton main onClick={onTables}>
              Voir les tables ouvertes
            </CardButton>
            <CardLink href="/games" onClick={onLeave}>
              Choisir un autre jeu
            </CardLink>
          </>
        }
      >
        {gone
          ? "La partie ne peut pas reprendre."
          : requested
            ? "L’hôte l’a fermée avant de te répondre."
            : won
              ? "L’hôte a arrêté la partie : c’est gagné pour toi !"
              : "La partie est arrêtée pour tout le monde."}
      </FrameCard>
    </main>
  );
}

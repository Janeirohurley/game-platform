"use client";

import { useEffect, useState } from "react";

import { ARCADE_FONTS } from "@/components/arcade-fonts";
import {
  CardButton,
  CardLink,
  FrameCard,
} from "@/components/game-frame/frame-card";
import { PaidBackCard } from "@/components/paid/end-cards";
import { money, type PaidStake } from "@/lib/games/paid";
import type { LobbyStakeView } from "@/lib/realtime/types";
import { cn } from "cn";

const HELD: Record<string, string> = {
  held: "La partie ne peut pas reprendre. Ton entrée est gardée, elle revient toute seule dans quelques minutes.",
  paid: "La partie est finie, et tu as gagné. Regarde « Tes points ».",
  forfeited: "La partie est finie. Ton entrée est restée dans la cagnotte.",
  error: "Le site ne répond pas. Ton entrée est gardée, regarde « Tes points » dans quelques minutes.",
};

/** What the site did with the entry, asked when the table is lost. */
function useHold(roomId: string, wanted: boolean): string | null {
  const [status, setStatus] = useState<string | null>(null);
  useEffect(() => {
    if (!wanted) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stale = false;
    const ask = async () => {
      const next: string | null = await fetch(
        `/api/wallet/games/${encodeURIComponent(roomId)}`,
        { cache: "no-store" },
      )
        .then((response) => (response.ok ? response.json() : Promise.reject()))
        .then(
          ({ myHold }) => myHold?.status ?? null,
          () => "error",
        );
      if (stale) return;
      setStatus(next);
      // The site gives it back by itself, within a minute or two.
      if (next === "held" || next === "error") timer = setTimeout(ask, 10_000);
    };
    void ask();
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [roomId, wanted]);
  return status;
}

/** The table is over for good: nobody can come back to it. */
export function TableClosed({
  requested,
  gone,
  removed,
  lostEntry,
  won,
  roomId,
  paid,
  onTables,
  onLeave,
}: {
  /** The viewer was still waiting for an answer. */
  requested: boolean;
  /** The server lost the table, nobody closed it. */
  gone: boolean;
  /** An administrator closed the account of the viewer. */
  removed: boolean;
  /** Removed in the middle of a paid match. */
  lostEntry: boolean;
  /** The host gave up against the viewer. */
  won: boolean;
  roomId: string;
  /** The viewer at a paid table. */
  paid?: { stake: LobbyStakeView & PaidStake; received: number; seated: boolean };
  onTables: () => void;
  /** Before going elsewhere. */
  onLeave: () => void;
}) {
  const hold = useHold(roomId, Boolean(gone && paid?.seated));
  const back =
    paid?.seated && (paid.stake.refunded || hold === "released")
      ? paid.stake.refunded || "outage"
      : null;

  if (removed) {
    return (
      <main lang="fr" className={cn(ARCADE_FONTS, "fixed inset-0 bg-[#33207a]")}>
        <FrameCard
          title="Ton compte est fermé"
          actions={
            <CardLink href="/" onClick={onLeave}>
              Retour à l’accueil
            </CardLink>
          }
        >
          {`Tu as quitté la table.${lostEntry ? " Ton entrée reste dans la cagnotte." : ""}`}
        </FrameCard>
      </main>
    );
  }

  if (paid && back) {
    return (
      <main
        lang="fr"
        className={cn(ARCADE_FONTS, "fixed inset-0 bg-[#33207a]")}
      >
        <PaidBackCard
          stake={paid.stake}
          reason={back}
          received={paid.received || paid.stake.amount}
          onTables={onTables}
          onLeave={onLeave}
        />
      </main>
    );
  }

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
        {paid?.seated && (paid.received > 0 || (gone && hold !== null))
          ? paid.received > 0
            ? `Tu as gagné ${money(paid.received)}. Ils sont dans ton solde.`
            : HELD[hold ?? ""] ?? "La partie ne peut pas reprendre."
          : gone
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

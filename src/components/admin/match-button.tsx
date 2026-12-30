"use client";

import { useState, type ReactNode } from "react";

import { plural } from "@/components/profile/profile-shared";
import { signedPoints } from "@/components/wallet/wallet-shared";
import { agoText, formatDuration } from "@/lib/admin/format";
import type { AdminMatch } from "@/lib/admin/queries";
import { cn } from "cn";
import { OUTCOMES } from "./match-view";
import { Modal } from "./modal";
import { BUTTON_MAUVE, count, gameLabel, HINT, Pill, Who } from "./ui";

/** A finished match, to read only. */
export function MatchButton({
  match,
  label,
  className,
  children,
}: {
  match: AdminMatch;
  label?: string;
  className?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const missing = match.playerCount - match.players.length;

  return (
    <>
      <button type="button" aria-label={label} onClick={() => setOpen(true)} className={className}>
        {children}
      </button>
      {open && (
        <Modal
          title={`${gameLabel(match.gameId)}, ${agoText(new Date(match.playedAt))}`}
          subtitle={`${plural(match.playerCount, "joueur")}${match.seconds > 0 ? `, ${formatDuration(match.seconds)}` : ""}`}
          onClose={close}
        >
          <ul className="mt-5 grid gap-2.5">
            {match.players.map((player) => (
              <li key={player.userId} className="flex min-h-[78px] items-center gap-3 rounded-[14px] bg-[#f5f3fb] px-4 py-3">
                <Who image={player.image} robot={player.isBot} name={player.name}>
                  Cote {count(player.ratingAfter)} ({signedPoints(player.ratingChange)})
                  {player.xpEarned > 0 && `, ${count(player.xpEarned)} XP`}
                </Who>
                <span className="ml-auto">
                  <Pill tone={OUTCOMES[player.outcome].tone}>{OUTCOMES[player.outcome].label}</Pill>
                </span>
              </li>
            ))}
          </ul>
          {missing > 0 && (
            <p className={cn(HINT, "mt-3")}>
              {missing > 1 ? `${missing} autres joueurs n’ont` : "Un autre joueur n’a"} pas de compte, ou plus de compte.
            </p>
          )}
          <p className={cn(HINT, "mt-4")}>Une partie finie ne se modifie pas.</p>
          <button type="button" onClick={close} className={cn(BUTTON_MAUVE, "mt-4 h-11 w-full text-base")}>
            Fermer
          </button>
        </Modal>
      )}
    </>
  );
}

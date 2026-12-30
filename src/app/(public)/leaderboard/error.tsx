"use client";

import { useEffect } from "react";

import ArcadeShell from "@/components/arcade-shell";
import { BUTTON, BUTTON_YELLOW } from "@/components/arcade-styles";
import s from "@/components/leaderboard/leaderboard.module.css";
import { CARD, LILITA } from "@/components/wallet/wallet-shared";
import { cn } from "cn";

export default function LeaderboardError({ error, retry }: { error: Error; retry: () => void }) {
  useEffect(() => console.error(error), [error]);

  return (
    <ArcadeShell>
      <div className={s.page}>
        <div className={s.title}>
          <h1 className={LILITA}>Classement</h1>
        </div>
        <section role="alert" className={cn(CARD, s.message, s.nobody, s.failed)}>
          <h2 className={LILITA}>Le classement ne répond pas</h2>
          <p>Tes trophées sont bien gardés. Attends un peu, puis réessaie.</p>
          <button
            type="button"
            onClick={() => retry()}
            className={cn(BUTTON, BUTTON_YELLOW, "mx-auto cursor-pointer focus-visible:outline-[#5b3fd0]")}
          >
            Réessayer
          </button>
        </section>
      </div>
    </ArcadeShell>
  );
}

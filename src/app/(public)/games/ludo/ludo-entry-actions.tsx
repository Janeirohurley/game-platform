"use client";

import Link from "next/link";
import { useState } from "react";
import { Globe, Joystick } from "lucide-react";

interface LudoEntryActionsProps {
  signedIn: boolean;
  playableOnline: boolean;
}

/**
 * Landing page play actions: simple, professional links to the two ways
 * to play. The online create-room flow lives on its own page
 * (/games/ludo/play) so the landing stays clean and lightweight.
 */
export function LudoEntryActions({ signedIn, playableOnline }: LudoEntryActionsProps) {
  const [joining, setJoining] = useState(false);

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3">
        {playableOnline && (
          <Link
            href={signedIn ? "/games/ludo/play" : "/sign-in?callbackUrl=%2Fgames%2Fludo%2Fplay"}
            onClick={() => setJoining(true)}
            className="inline-flex h-10 items-center gap-2 rounded-[10px] bg-violet-500 px-4 text-sm font-medium text-white outline-none transition-colors hover:bg-violet-400 focus-visible:ring-2 focus-visible:ring-violet-400"
          >
            <Globe className="size-4" strokeWidth={1.5} aria-hidden />
            {joining ? "Chargement…" : "Jouer en ligne"}
          </Link>
        )}

        <Link
          href="/games/ludo/local"
          className="inline-flex h-10 items-center gap-2 rounded-[10px] bg-white/[0.05] px-4 text-sm font-medium text-white ring-1 ring-inset ring-white/[0.06] outline-none transition-colors hover:bg-white/[0.08] focus-visible:ring-2 focus-visible:ring-violet-400"
        >
          <Joystick className="size-4" strokeWidth={1.5} aria-hidden />
          Jouer en local
        </Link>
      </div>

      {!signedIn && playableOnline && (
        <p className="mt-3 text-[12px] text-white/35">
          Connecte-toi pour créer une room en ligne
        </p>
      )}
    </div>
  );
}

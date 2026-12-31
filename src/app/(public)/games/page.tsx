import { Suspense } from "react";
import type { Metadata } from "next";

import ArcadeShell from "@/components/arcade-shell";
import { LivePreview } from "@/components/parties/live-preview";
import { listGames } from "@/lib/games/registry";
import { getPartyViewer } from "@/lib/parties/viewer";
import { getClosedRules } from "@/lib/site-rules";
import { GamesBrowser } from "./games-browser";

export const metadata: Metadata = {
  title: "Jeux",
  description:
    "Tous les jeux de Game Arena : seul, à deux sur le même écran ou en ligne.",
};

/** Apart: the shelves never wait for the session nor the prices. */
async function Live() {
  return <LivePreview viewer={await getPartyViewer()} />;
}

export default async function GamesPage() {
  const closed = await getClosedRules();
  return (
    <ArcadeShell>
      <GamesBrowser games={listGames().filter(({ id }) => !closed.includes(`game:${id}`))} />
      <Suspense>
        <Live />
      </Suspense>
    </ArcadeShell>
  );
}

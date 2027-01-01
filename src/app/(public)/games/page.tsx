import type { Metadata } from "next";

import ArcadeShell from "@/components/arcade-shell";
import { LivePreview } from "@/components/parties/live-preview";
import { listGames } from "@/lib/games/registry";
import { getClosedRules } from "@/lib/site-rules";
import { GamesBrowser } from "./games-browser";

export const metadata: Metadata = {
  title: "Jeux",
  description:
    "Tous les jeux de Game Arena : seul, à deux sur le même écran ou en ligne.",
};

/** Seconds: coming back to the library shows it at once. */
export const unstable_dynamicStaleTime = 30;

export default async function GamesPage() {
  const closed = await getClosedRules();
  return (
    <ArcadeShell>
      <GamesBrowser games={listGames().filter(({ id }) => !closed.includes(`game:${id}`))} />
      <LivePreview />
    </ArcadeShell>
  );
}

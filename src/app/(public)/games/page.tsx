import type { Metadata } from "next";

import ArcadeShell from "@/components/arcade-shell";
import { listGames } from "@/lib/games/registry";
import { GamesBrowser } from "./games-browser";

export const metadata: Metadata = {
  title: "Jeux",
  description:
    "Tous les jeux de Game Arena : seul, à deux sur le même écran ou en ligne.",
};

export default function GamesPage() {
  return (
    <ArcadeShell>
      <GamesBrowser games={listGames()} />
    </ArcadeShell>
  );
}

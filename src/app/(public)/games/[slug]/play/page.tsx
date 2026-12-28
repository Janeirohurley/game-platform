import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";

import ArcadeShell from "@/components/arcade-shell";
import { GameUnavailableNotice } from "@/components/game-unavailable-notice";
import { PlayOnline } from "@/components/realtime/match";
import { auth } from "@/lib/auth";
import {
  gameName,
  getGameBySlug,
  isGamePlayableOnline,
  tablePlayerCounts,
} from "@/lib/games/registry";

interface PlayPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({
  params,
}: PlayPageProps): Promise<Metadata> {
  const game = getGameBySlug((await params).slug);
  return { title: game ? `Tables ouvertes · ${gameName(game)}` : "Jeux" };
}

/** « Tables ouvertes », then the match: one page for every online game. */
export default async function PlayPage({ params }: PlayPageProps) {
  const game = getGameBySlug((await params).slug);
  if (!game) notFound();

  if (!isGamePlayableOnline(game.slug)) {
    return (
      <ArcadeShell>
        <div className="dark m-auto p-4">
          <GameUnavailableNotice gameTitle={gameName(game)} backHref="/games" />
        </div>
      </ArcadeShell>
    );
  }

  const session = await auth.api.getSession({ headers: await headers() });
  return (
    <PlayOnline
      gameId={game.slug}
      allowedPlayerCounts={tablePlayerCounts(game.slug)}
      viewerUserId={session?.user.id ?? ""}
    />
  );
}

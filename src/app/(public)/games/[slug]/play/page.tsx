import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";

import ArcadeShell from "@/components/arcade-shell";
import { closedGamePage } from "@/components/closed-game";
import { GameUnavailableNotice } from "@/components/game-unavailable-notice";
import { PlayOnline } from "@/components/realtime/match";
import { auth } from "@/lib/auth";
import { getPaidRules } from "@/lib/wallet/paid-rules";
import {
  gameName,
  getGameBySlug,
  isGamePlayableOnline,
  tablePlayerCounts,
} from "@/lib/games/registry";
import { gamePreview } from "@/lib/previews/preview";

interface PlayPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({
  params,
}: PlayPageProps): Promise<Metadata> {
  const game = getGameBySlug((await params).slug);
  if (!game) return { title: "Jeux" };
  return {
    title: `Tables ouvertes · ${gameName(game)}`,
    description: "Rejoins une table, ou ouvre la tienne.",
    ...gamePreview(game.slug),
  };
}

/** « Tables ouvertes », then the match: one page for every online game. */
export default async function PlayPage({ params }: PlayPageProps) {
  const game = getGameBySlug((await params).slug);
  if (!game) notFound();
  const closed = await closedGamePage(game.id, { seated: true });
  if (closed) return closed;

  if (!isGamePlayableOnline(game.slug)) {
    return (
      <ArcadeShell>
        <div className="dark m-auto p-4">
          <GameUnavailableNotice gameTitle={gameName(game)} backHref="/games" />
        </div>
      </ArcadeShell>
    );
  }

  const [session, paid] = await Promise.all([
    auth.api.getSession({ headers: await headers() }),
    getPaidRules(),
  ]);
  return (
    <PlayOnline
      gameId={game.slug}
      paidOpen={paid !== null}
      allowedPlayerCounts={tablePlayerCounts(game.slug)}
      viewerUserId={session?.user.id ?? ""}
    />
  );
}
